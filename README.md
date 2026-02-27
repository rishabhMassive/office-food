# Office Feud (Office Food)

A bright, multiplayer, office‑themed party game inspired by Family Feud. Host controls the flow, teams buzz in, and scores update in real‑time.

## Monorepo Structure
- `frontend/` React + Vite client
- `backend/` Node + Express + Socket.IO server

## Local Development
### Backend
```bash
cd backend
npm install
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

## Deploy (Vercel + Render)
- Frontend: deploy `frontend/` on Vercel.
- Backend: deploy `backend/` on Render as a Web Service.
- Set `VITE_BACKEND_URL` in Vercel to your Render service URL.

## Notes
- Host reconnect uses a host key stored in local storage.
- Free backend hosts may sleep when inactive.
