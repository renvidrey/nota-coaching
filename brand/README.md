# Charte Nota Coachings

Kit de marque utilisé par l'application. Les fichiers servis au navigateur sont dans
`public/brand/` ; ce dossier-ci garde les sources et la référence.

## Palette

| Rôle       | Nom         | Hex       | Usage dans l'app                                    |
| ---------- | ----------- | --------- | --------------------------------------------------- |
| Primaire   | Navy Blue   | `#0A2540` | Texte, barre latérale, boutons principaux, bandeau  |
| Secondaire | Emerald     | `#007F5F` | Succès (« soldé », « vérifié »), montants payés     |
| Accent     | Warm Orange | `#FF6F3C` | Action forte, alertes « reste à encaisser », filets |
| Neutre     | White       | `#FFFFFF` | Cartes, surfaces, texte sur navy                    |

Teintes dérivées : fond crème `#FBF9F4`, sable `#F3EEE4`, filet `#E6E1D6`, ardoise `#5A6472`.
Toutes les valeurs sont converties en `oklch` dans `src/styles.css` (`:root` et `.dark`).

Règle de contraste : sur l'orange, le texte est **navy** (5,6:1), jamais blanc (2,8:1). Le
mockup d'origine montre du blanc sur orange ; l'app applique la variante accessible.

## Typographie

**Plus Jakarta Sans** (400 à 800), chargée depuis Google Fonts dans `src/routes/__root.tsx`.
Titres en `font-bold` + `tracking-tight`, libellés secondaires en petites capitales espacées.

## Fichiers

| Fichier                                                          | Description                                |
| ---------------------------------------------------------------- | ------------------------------------------ |
| `nota-logo-source.png`                                           | Logo d'origine, navy sur fond transparent  |
| `charte-graphique.png`                                           | Planche de la charte (couleurs et boutons) |
| `../public/brand/nota-logo-navy.png`                             | Logo complet navy (fonds clairs)           |
| `../public/brand/nota-logo-white.png`                            | Logo complet blanc (fonds navy)            |
| `../public/brand/nota-mark-navy.png`                             | Symbole seul, navy                         |
| `../public/brand/nota-mark-white.png`                            | Symbole seul, blanc                        |
| `../public/favicon.ico` / `favicon.png`                          | Favicon (marque blanche sur carré navy)    |
| `../public/icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | Icônes PWA                                 |

Pour régénérer les déclinaisons après un changement de source :

```sh
python scripts/generate-brand-assets.py
```

## Composants

- `src/components/nota/Brand.tsx` : `BrandLogo` (logo complet) et `BrandMark` (symbole).
- Utilitaires CSS : `brand-panel` (panneau navy dégradé), `brand-rule` (filet orange/émeraude),
  `brand-arch` (arches en filigrane).
- Le reçu (`src/lib/receipt.ts`) reprend le bandeau navy, le logo blanc, le filet orange et le
  bloc montant émeraude : l'image exportée reste cohérente avec l'interface.
