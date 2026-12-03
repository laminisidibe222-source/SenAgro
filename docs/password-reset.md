# Récupération de mot de passe (SenAgro, et kit pour les autres SaaS)

Un utilisateur qui oublie son mot de passe clique sur **« Mot de passe oublié ? »**
(page de connexion) → reçoit un lien par e-mail → choisit un nouveau mot de passe →
est connecté directement.

## Ce que fait le serveur

| Étape | Action | Fichier |
| --- | --- | --- |
| Demande | `POST /api/auth { action: "request_reset", email }` | `api/auth.js` |
| Émission | Jeton de 32 octets, **stocké haché** (SHA-256), 45 min, usage unique | `api/_lib/reset.js` |
| Changement | `POST /api/auth { action: "reset", token, password }` → consomme le jeton, écrit le hash, renvoie une session | `api/_lib/reset.js` |
| E-mail | Lien `…/#/reset?token=…`, HTML + texte | `api/_lib/mail.js` |
| Pages | `/forgot` et `/reset` | `src/pages/Forgot.tsx`, `src/pages/Reset.tsx` |

## Les trois règles qui évitent les trous de sécurité

1. **Réponse identique** que l'adresse existe ou non (`200` + même message). Sinon
   l'écran devient un annuaire de clients.
2. **Jeton haché en base**, usage unique, 45 minutes, et toute nouvelle demande périme
   les jetons encore ouverts. Un jeton rejoué renvoie *« Ce lien a expiré ou a déjà servi »*
   — le message est le même pour « inconnu », « expiré » et « déjà utilisé ».
3. **Sessions antérieures tuées.** Les JWT sont sans état (`7d`). Chaque jeton porte
   maintenant un claim `pca` (date du dernier changement de mot de passe) ; `requireAuth`
   refuse tout jeton plus ancien. Sans ça, un mot de passe volé restait valable 7 jours
   *après* la réinitialisation.

Limites anti-abus, en base : `cooldown` 60 s, max 5 demandes / 24 h par compte,
8 / heure par IP (IP **hachée salée**, jamais en clair).

## Activer l'envoi réel (aucun domaine nécessaire)

Le transport se choisit par variable d'environnement :

| `MAIL_TRANSPORT` | Ce qu'il faut | Domaine ? |
| --- | --- | --- |
| `brevo` | `BREVO_API_KEY` + une **adresse expéditrice vérifiée** dans Brevo | **non** (recommandé) |
| `smtp` | `SMTP_URL` — Gmail + mot de passe d'application (2FA) | **non** |
| `resend` | `RESEND_API_KEY` + domaine vérifié | oui |
| `console` (défaut) | rien — le lien s'écrit dans les logs | — |

```bash
# Brevo (gratuit, 300 e-mails/jour), sans domaine :
BREVO_API_KEY=xkeysib-...
MAIL_FROM="SenAgro <monadresse@gmail.com>"
MAIL_TRANSPORT=brevo

# Gmail (aucun compte à créer) :
SMTP_URL="smtp://monadresse%40gmail.com:motdepasseapplication@smtp.gmail.com:465"
MAIL_FROM="SenAgro <monadresse@gmail.com>"
MAIL_TRANSPORT=smtp
```

`APP_URL` fixe la racine des liens (`https://senagro.vercel.app`). En local, elle pointe
sur `http://localhost:5176`.

**Tant que `MAIL_TRANSPORT=console`, un utilisateur réel ne reçoit rien** : la page dit
« si un compte existe, le lien vient de partir » et rien n'arrive. C'est voulu pour le
développement, pas pour la production.

## Migration base

```bash
# une seule fois, sur la base existante (additif, rien n'est supprimé)
psql "$DATABASE_URL" -f db/reset.sql
```

Effet de bord assumé : `password_changed_at` vaut `now()` pour les comptes existants,
donc **les sessions ouvertes avant le déploiement sont invalidées** (les utilisateurs
se reconnectent une fois). C'est le prix de la règle n°3.

## Porter le kit sur un autre SaaS (TrainWise, SmaAlbum, …)

Le code est sans dépendance hors `nodemailer` (uniquement si `MAIL_TRANSPORT=smtp`).
Pour chaque app, quatre gestes :

1. **Base** : copier `db/reset.sql` (la table `password_resets` + la colonne
   `password_changed_at` sur votre table `users`).
2. **Serveur** : copier `api/_lib/reset.js` et `api/_lib/mail.js`, puis brancher les deux
   actions `request_reset` / `reset` dans l'endpoint d'auth existant.
3. **Sessions** : ajouter le claim `pca` au JWT et le contrôle dans le garde d'auth
   (c'est le seul point qui dépend de la forme de votre session).
4. **Client** : copier `Forgot.tsx` / `Reset.tsx`, deux routes, un lien dans la page de
   connexion. Adapter uniquement les couleurs et le nom de la marque.

Variables à poser sur **chaque** projet Vercel : `APP_URL`, `MAIL_FROM`,
`MAIL_TRANSPORT`, plus la clé du transport. Une seule clé Brevo peut servir les cinq
apps (chaque app garde son `MAIL_FROM`, mais Brevo n'autorise que les expéditeurs
vérifiés : pour plusieurs marques sans domaine, utilisez la même adresse expéditrice
et changez le **nom** affiché).

## Vérifié de bout en bout

- Lien valide → `200` + session → arrivée sur `/#/dashboard`.
- Ancien mot de passe après reset → `401` ; nouveau → `200`.
- Ancien JWT après reset → `401` (sessions tuées).
- Jeton expiré → `400` ; jeton rejoué → `400` ; jeton inventé → `400` (même message).
- Adresse inconnue → `200`, corps identique à une adresse connue.
- Deux demandes coup sur coup → la seconde est limitée (aucun second lien émis).
- Mot de passe de 5 caractères → `400` explicite.
