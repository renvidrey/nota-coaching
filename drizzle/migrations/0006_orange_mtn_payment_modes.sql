ALTER TYPE public.payment_mode ADD VALUE IF NOT EXISTS 'orange_money';
ALTER TYPE public.payment_mode ADD VALUE IF NOT EXISTS 'mtn_money';
CREATE OR REPLACE FUNCTION public.payment_allowed_mode() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.mode::text NOT IN ('orange_money', 'mtn_money') THEN
  RAISE EXCEPTION 'Choisissez Orange Money ou MTN Money pour un nouveau paiement.';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER payment_allowed_mode BEFORE INSERT ON public.payments FOR EACH ROW EXECUTE FUNCTION public.payment_allowed_mode();