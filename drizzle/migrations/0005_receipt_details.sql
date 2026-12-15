ALTER TABLE public.payments
  ADD COLUMN adresse_facturation text,
  ADD COLUMN lignes_recu jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN remise integer NOT NULL DEFAULT 0,
  ADD COLUMN tva_taux numeric(5,2) NOT NULL DEFAULT 0;

ALTER TABLE public.payments
  ADD CONSTRAINT payments_remise_positive CHECK (remise >= 0),
  ADD CONSTRAINT payments_tva_taux_valide CHECK (tva_taux >= 0 AND tva_taux <= 100),
  ADD CONSTRAINT payments_lignes_recu_tableau CHECK (jsonb_typeof(lignes_recu) = 'array');

UPDATE public.payments
SET lignes_recu = jsonb_build_array(
  jsonb_build_object(
    'description', CASE WHEN kind = 'membership' THEN 'RENOUVELLEMENT ABONNEMENT (1 AN)' ELSE 'INSCRIPTION PROGRAMME' END,
    'quantity', 1,
    'unit_price', montant
  )
)
WHERE jsonb_array_length(lignes_recu) = 0;

CREATE OR REPLACE FUNCTION public.payment_before()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  y int;
  n int;
  line jsonb;
  line_description text;
  line_quantity numeric;
  line_unit_price numeric;
  subtotal numeric := 0;
  taxable_total numeric;
  expected_total integer;
BEGIN
  IF tg_op = 'INSERT' THEN
    IF new.reference_transaction IS NOT NULL AND new.reference_transaction <> '' AND EXISTS (
      SELECT 1 FROM public.payments WHERE statut = 'valide' AND lower(reference_transaction) = lower(new.reference_transaction)) THEN
      RAISE EXCEPTION 'REFERENCE_DEJA_UTILISEE: la référence % a déjà été utilisée pour un autre paiement.', new.reference_transaction;
    END IF;

    IF jsonb_array_length(new.lignes_recu) = 0 THEN
      new.lignes_recu := jsonb_build_array(
        jsonb_build_object(
          'description', CASE WHEN new.kind = 'membership' THEN 'RENOUVELLEMENT ABONNEMENT (1 AN)' ELSE 'INSCRIPTION PROGRAMME' END,
          'quantity', 1,
          'unit_price', new.montant
        )
      );
    END IF;

    IF jsonb_array_length(new.lignes_recu) > 8 THEN
      RAISE EXCEPTION 'Un reçu ne peut contenir plus de 8 lignes.';
    END IF;

    FOR line IN SELECT value FROM jsonb_array_elements(new.lignes_recu) LOOP
      line_description := trim(COALESCE(line ->> 'description', ''));
      BEGIN
        line_quantity := (line ->> 'quantity')::numeric;
        line_unit_price := (line ->> 'unit_price')::numeric;
      EXCEPTION WHEN invalid_text_representation THEN
        RAISE EXCEPTION 'Chaque ligne du reçu doit avoir une quantité et un prix unitaire valides.';
      END;
      IF line_description = '' OR line_quantity IS NULL OR line_unit_price IS NULL
        OR line_quantity <= 0 OR line_unit_price < 0
        OR line_quantity <> trunc(line_quantity) OR line_unit_price <> trunc(line_unit_price) THEN
        RAISE EXCEPTION 'Chaque ligne du reçu doit avoir une description, une quantité entière positive et un prix entier.';
      END IF;
      subtotal := subtotal + line_quantity * line_unit_price;
    END LOOP;

    taxable_total := subtotal - new.remise;
    IF taxable_total <= 0 THEN
      RAISE EXCEPTION 'La remise doit être inférieure au sous-total.';
    END IF;
    expected_total := round(taxable_total + taxable_total * new.tva_taux / 100)::integer;
    IF new.montant <> expected_total THEN
      RAISE EXCEPTION 'Le montant du paiement ne correspond pas au total du reçu (% XAF).', expected_total;
    END IF;

    new.adresse_facturation := NULLIF(trim(new.adresse_facturation), '');
    new.statut := 'valide';
    new.verifie := false;
    new.verifie_par := null;
    new.verifie_le := null;
    new.motif_annulation := null;
    new.created_by := auth.uid();
    new.created_at := now();
    y := extract(year FROM now())::int;
    INSERT INTO public.receipt_counters (year, last_value) VALUES (y, 1)
      ON CONFLICT (year) DO UPDATE SET last_value = public.receipt_counters.last_value + 1
      RETURNING last_value INTO n;
    new.numero_recu := 'NC-' || y || '-' || lpad(n::text, 4, '0');
    RETURN new;
  END IF;

  IF row(new.kind, new.enrollment_id, new.membership_id, new.montant, new.date_paiement, new.mode,
         new.reference_transaction, new.preuve_path, new.numero_recu, new.created_by, new.created_at,
         new.adresse_facturation, new.lignes_recu, new.remise, new.tva_taux)
     IS DISTINCT FROM row(old.kind, old.enrollment_id, old.membership_id, old.montant, old.date_paiement, old.mode,
         old.reference_transaction, old.preuve_path, old.numero_recu, old.created_by, old.created_at,
         old.adresse_facturation, old.lignes_recu, old.remise, old.tva_taux) THEN
    RAISE EXCEPTION 'Un paiement enregistré ne peut pas être modifié. Annulez-le avec un motif.';
  END IF;
  IF new.statut <> old.statut THEN
    IF old.statut = 'annule' THEN RAISE EXCEPTION 'Un paiement annulé ne peut pas être rétabli.'; END IF;
    IF coalesce(trim(new.motif_annulation), '') = '' THEN RAISE EXCEPTION 'Le motif d''annulation est obligatoire.'; END IF;
  ELSIF new.motif_annulation IS DISTINCT FROM old.motif_annulation THEN
    RAISE EXCEPTION 'Le motif ne peut pas être modifié.';
  END IF;
  IF new.verifie <> old.verifie THEN
    IF NOT public.has_role(auth.uid(), 'boss') THEN RAISE EXCEPTION 'Seul le boss peut vérifier un paiement.'; END IF;
    new.verifie_par := CASE WHEN new.verifie THEN auth.uid() ELSE null END;
    new.verifie_le := CASE WHEN new.verifie THEN now() ELSE null END;
  ELSE
    new.verifie_par := old.verifie_par;
    new.verifie_le := old.verifie_le;
  END IF;
  RETURN new;
END $$;