# CreatorMitra in Google Antigravity

Open the repository root as the workspace. The React/Vite client is in `client/` and the Express API is in `server/`. Run `npm run dev` in each directory. Open `http://localhost:5173/make-reel` for the standalone video editor.

- `client/src/ReelBuilder.tsx` is shared by the dashboard editor and the standalone Make Reel app. Project files, media and the active draft use IndexedDB in `client/src/reelProject.ts`.
- `client/src/reelAutoEdit.ts` builds cuts, portrait framing, subtitles and the cover image. Keep the offline path working with local files and the bundled speech engine when cloud credentials are absent.
- The server owns provider credentials. The Make Reel cloud tools use the Google, Instagram and ElevenLabs routes under `/api/advanced`. The integration tests use sample media and mocked provider responses.
- Run `npm --prefix client run build`, `npm --prefix server run build`, and `npm --prefix server test`. From `client/`, run `npm run test:e2e -- make-reel.spec.ts reel-auto-edit.spec.ts` to verify project switching and editing.
