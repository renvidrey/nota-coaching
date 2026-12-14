# Nota Coaching

Voici le cahier des charges de mon projet (PDF joint) et voici le prompt pour lancer :

Tu construis "Nota Coachings", une application web pour une petite structure de coaching (3 personnes d'équipe + des élèves). Elle remplace Canva, WhatsApp et Google Sheets pour les ventes, les paiements et les reçus. Interface 100% en français, épurée, moderne, pensée d'abord pour le téléphone (mobile-first), installable (PWA).

STACK
React + TypeScript + Tailwind + shadcn/ui + Supabase (auth, Postgres, Storage privé). Montants en XAF (FCFA), toujours des ENTIERS, formatés "25 000 XAF".

CONNEXION
Connexion par email avec lien magique (pas de mot de passe). Pas d'inscription libre : seuls les emails déjà créés par l'équipe peuvent se connecter.

RÔLES (table user_roles séparée, jamais dans le profil)

- boss : voit tout, peut vérifier les paiements
- secretaire : gère étudiants, promos, inscriptions, paiements, reçus, rapports
- moderateur : gère les classes (lecture seule sur les finances)
- eleve : voit uniquement ses propres données
  Applique le Row Level Security sur TOUTES les tables. Un élève ne doit jamais voir les données d'un autre.

TABLES

- profiles (id, nom_complet, email, telephone)
- user_roles (user_id, role)
- promos (id, nom, date_debut, capacite, prix_normal, prix_promo nullable, nom_promo nullable)
- students (id, user_id nullable, nom_complet "tel que sur la pièce d'identité", email, telephone, created_at)
- enrollments (id, student_id, promo_id, prix_convenu FIGÉ à l'inscription, type_tarif normal|promo, nom_promo_appliquee, date_limite_paiement)
- memberships (id, student_id, origine programme|livre, date_debut, date_fin = date_debut + 1 an calculée automatiquement)
- payments (id, kind enrollment|membership, enrollment_id nullable, membership_id nullable, montant, date_paiement, mode, reference_transaction, preuve_path, numero_recu unique, statut valide|annule, motif_annulation, verifie bool, verifie_par, created_by, created_at)
- audit_log (qui, action, table, id, date)
- settings (prix_renouvellement = 25000, duree_grace_jours = 7)

RÈGLES MÉTIER (appliquées par la base de données, pas seulement par l'écran)

- Le reste à payer est CALCULÉ (vue SQL) : prix_convenu - somme des paiements valides. Jamais saisi.
- Statut d'inscription calculé : "soldée" si reste = 0 ; "expirée" si date limite dépassée et non soldée ; sinon "réservée".
- Places d'une promo : soldées + réservées non expirées comptent. Afficher soldées / réservées / restantes.
- AUCUN paiement ne peut être supprimé (pas de DELETE). On l'annule avec un motif obligatoire, la ligne reste visible.
- reference_transaction unique parmi les paiements valides ; si elle existe déjà, bloquer et avertir.
- numero_recu généré par la base, format NC-2027-0001, sans doublon possible.
- Rien n'est stocké de la carte d'identité : seul le champ nom_complet est saisi.
- Une date_fin d'abonnement se recalcule : un paiement de renouvellement valide ajoute 1 an à la date_fin.
- Chaque création/modification/annulation écrit dans audit_log.

ÉCRANS À CONSTRUIRE MAINTENANT

1. Connexion.
2. Tableau de bord (boss et secrétaire) : places soldées, places réservées, total encaissé, reste à encaisser.
3. Promos : liste, créer, modifier.
4. Étudiants : liste avec recherche, ajouter (alerte si email ou téléphone en double), fiche étudiant avec onglets Identité et Finances (prix, promo appliquée, paiements, preuves, reste dû).
5. Inscription d'un étudiant dans une promo (choix tarif normal ou promo, date limite).
6. Enregistrer un paiement : montant, date, mode (Mobile Money, espèces, virement), référence, photo de la preuve (compressée côté téléphone avant envoi, stockée dans un bucket PRIVÉ avec liens temporaires).
7. Reçu : généré dans le navigateur en image/PDF, avec numéro, nom complet, montant, reste dû, date. Bouton "Partager" qui utilise le partage natif du téléphone (Web Share API) pour l'envoyer sur WhatsApp.
8. Case "Vérifié" sur les paiements, utilisable par le boss, y compris en lot.
9. Import des membres actuels par fichier Excel/CSV (nom_complet, email, telephone, date_debut) avec aperçu, contrôle des doublons et des dates invalides avant validation. La date_fin se calcule automatiquement.
10. Page "Abonnements à relancer" : membres dont la fin est dans 30 jours ou moins, ou en période de grâce (7 jours après la fin), avec statut actif / à renouveler / en grâce / à retirer.

STYLE
Épuré, moderne, beaucoup d'espace, une couleur d'accent, grands boutons tactiles, formulaires courts. Navigation basse sur mobile.

NE CONSTRUIS PAS MAINTENANT
Formation, leçons, certificats, points, classement, envoi automatique d'emails, rapports PDF. Ils viendront dans les prochains prompts.

À LA FIN
Crée 3 comptes de test (boss, secrétaire, élève) et vérifie par un test que l'élève ne peut lire ni les paiements ni les étudiants des autres, et que la secrétaire ne peut supprimer aucun paiement.

This project was built with [Lovable](https://lovable.dev).

## Charte graphique

L'interface suit la charte Nota Coachings : Navy Blue `#0A2540` (structure), Emerald `#007F5F`
(succès), Warm Orange `#FF6F3C` (accent) et blanc (surfaces). Les tokens sont définis en `oklch`
dans `src/styles.css`, les logos et icônes dans `public/brand/`.

- Kit de marque et règles d'usage : [`brand/README.md`](brand/README.md)
- Aperçus : [`brand/previews/`](brand/previews/)
- Régénérer les déclinaisons du logo : `python scripts/generate-brand-assets.py`

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/4709627b-b7ff-4f94-ad98-a9392d96cb3b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
