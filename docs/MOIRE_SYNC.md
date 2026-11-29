# Mettre en route Moire Sync et les services de suivi

Ce guide se fait une seule fois, en 20 minutes environ. À la fin, tu peux te connecter dans Moire avec ton propre compte, synchroniser profils, bibliothèque et progression entre téléphone, PC et TV, et connecter Trakt, Simkl et MDBList.

Tout est gratuit pour un usage privé.

## 1. Créer le serveur Moire Sync (Supabase)

1. Va sur [supabase.com](https://supabase.com) et crée un compte (connexion avec GitHub possible).
2. **New project** : nom `moire`, choisis un mot de passe de base de données (garde-le de côté), région **Europe (Paris ou Frankfurt)**. Plan gratuit.
3. Attends 1 à 2 minutes que le projet soit prêt.

### Installer les tables et fonctions

1. Dans le menu de gauche : **SQL Editor** puis **New query**.
2. Ouvre le fichier [`supabase/moire_sync.sql`](../supabase/moire_sync.sql) du dépôt, copie tout son contenu et colle-le.
3. Clique sur **Run**. Tu dois voir « Success. No rows returned ».

### Garder le service privé

1. **Authentication** puis **Sign In / Providers** (ou **Providers**) : laisse **Email** activé.
2. Désactive **Allow new users to sign up**. Plus personne ne peut créer de compte tout seul.
3. **Authentication** puis **URL Configuration** :
   - **Site URL** : `https://sijocha.github.io/ClaudeTV/compte/`
   - **Redirect URLs** : ajoute `https://sijocha.github.io/ClaudeTV/compte/`

### Créer ton compte et ceux de tes proches

1. **Authentication** puis **Users** puis **Add user** puis **Send invitation** : saisis l'e-mail.
2. La personne reçoit un e-mail, clique sur le lien et arrive sur « Mon compte Moire », où elle choisit son mot de passe.
3. Elle se connecte ensuite dans l'application avec cet e-mail et ce mot de passe.

Pour toi, tu peux aussi choisir **Create new user** avec un mot de passe directement (coche « Auto Confirm User »).

### Récupérer les deux clés

**Project Settings** puis **API** (ou **Data API** et **API Keys**) :
- **Project URL**, par exemple `https://abcdefgh.supabase.co`
- la clé **anon public** (ou « publishable »)

Ne copie jamais la clé **service_role** (ou « secret ») : elle donne tous les droits.

## 2. Créer les applis Trakt, Simkl et MDBList

### Trakt
1. Connecte-toi sur [trakt.tv](https://trakt.tv), puis va sur [trakt.tv/oauth/applications](https://trakt.tv/oauth/applications) et clique sur **New Application**.
2. Nom : `Moire`. **Redirect uri** : `nuvio://auth/trakt`
3. Coche les permissions `/checkin` et `/scrobble`, puis enregistre.
4. Note le **Client ID** et le **Client Secret**.

### Simkl
1. Connecte-toi sur [simkl.com](https://simkl.com), puis va sur [simkl.com/settings/developer](https://simkl.com/settings/developer/) et clique sur **Create new app**.
2. Nom : `Moire`. **Redirect URI** : `nuvio://auth/simkl`
3. Note le **Client ID**.

### MDBList
1. Connecte-toi sur [mdblist.com](https://mdblist.com), puis va dans tes préférences, section développeur / **OAuth applications**.
2. Crée une application `Moire`. Elle doit autoriser la connexion par code (« device authorization »).
3. Note le **Client ID**.

> Les liens de retour restent en `nuvio://` pour l'instant : c'est ce que l'application sait recevoir. Si l'appli Nuvio officielle est aussi installée, Android peut te demander laquelle ouvrir : choisis Moire.

## 3. Ajouter les clés dans GitHub

Sur GitHub : dépôt **ClaudeTV**, puis **Settings**, **Secrets and variables**, **Actions** et **New repository secret**, une fois pour chaque clé :

| Nom du secret | Valeur |
| --- | --- |
| `MOIRE_SUPABASE_URL` | la Project URL de Supabase |
| `MOIRE_SUPABASE_ANON_KEY` | la clé anon public de Supabase |
| `TRAKT_CLIENT_ID` | Client ID Trakt |
| `TRAKT_CLIENT_SECRET` | Client Secret Trakt |
| `SIMKL_CLIENT_ID` | Client ID Simkl |
| `MDBLIST_CLIENT_ID` | Client ID MDBList |

Le prochain build de l'APK les intègre automatiquement. Un build déjà lancé avant l'ajout d'un secret ne le voit pas : il faut attendre le suivant. Il manque un secret ? Le build fonctionne quand même : seule la connexion correspondante reste indisponible.

## Ce que Moire Sync gère

Comptes (e-mail et mot de passe), profils avec code PIN, addons, bibliothèque, progression de lecture, épisodes vus, réglages, rangées de l'accueil, collections, identifiants des services (TMDB, debrid…) et liste des appareils connectés.

Pas encore : connexion d'une TV par code, soirées de visionnage, suppression du compte depuis l'application.
