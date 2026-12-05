# Boli (بولی)

Put your mother tongue on the map. Pick your language, post one photo per
category (food, dress, book, instrument), and watch an arc fly from where you
are to your language's headquarters on a live 3D globe. One post is one point.

## Supabase features used

- **Postgres**: languages, profiles, posts, and a `language_scores` view.
- **Auth**: anonymous sign-ins, so nobody has to register.
- **Row Level Security**: public read; only the Edge Function can write posts.
- **Storage**: `photos` bucket, uploads limited to the user's own folder.
- **Edge Functions**: `submit-post` checks the photo with a vision model and scores it.
- **Realtime**: every new post appears on every open globe.

## Run locally

```bash
cp .env.example .env.local   # fill in the project URL and publishable key
npm install
npm run dev
```

## Project setup

1. Enable **Anonymous sign-ins** in Authentication settings.
2. Set the Edge Function secret `GEMINI_API_KEY` (Google AI Studio free tier).
   Optionally set `VISION_MODEL` (default `gemini-flash-latest`).
   Without a key, posts still score but their photos stay hidden.

Speaker counts are approximate and shown only for the per-million ranking.

## Test data

Rehearsal rows are marked `is_demo` in `posts`. Remove them all with:

```sql
delete from public.posts where is_demo;
```

## Phone QR code

The QR code points at `VITE_PUBLIC_URL` if set, otherwise the current address.
Set it to the deployed URL so phones can join.
