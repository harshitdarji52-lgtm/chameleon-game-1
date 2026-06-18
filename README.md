# Chameleon Hide & Seek — Multiplayer Game

A browser-based multiplayer hide-and-seek game inspired by Meccha Chameleon.
Paint your white body to blend into the environment, then hide from the seekers!

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Start the server
```bash
npm start
```

### 3. Open the game
Go to: **http://localhost:3000**

---

## How to Play Online with Friends (same WiFi / LAN)

1. Start the server on your PC
2. Find your local IP:
   - Windows: run `ipconfig` → look for IPv4 Address (e.g. `192.168.1.5`)
   - Mac/Linux: run `ifconfig` → look for `inet` address
3. Friends on the same network open: `http://YOUR_IP:3000`
4. One person creates a room → shares the 5-letter code → others join

---

## Play Over the Internet (free with ngrok)

1. Install ngrok: https://ngrok.com/download
2. Start your game server: `npm start`
3. In another terminal: `ngrok http 3000`
4. Share the `https://xxxx.ngrok.io` URL — anyone worldwide can join!

---

## Game Rules

### Phases
| Phase | Duration | What happens |
|-------|----------|--------------|
| **Paint** | 40 sec | Hiders paint their white body to match the environment |
| **Hide** | 15 sec | Hiders find their spot and freeze |
| **Seek** | 90 sec | Seekers hunt — hiders are invisible! |
| **Results** | 8 sec | Scores shown, next round starts |

### Controls
| Key | Action |
|-----|--------|
| WASD / Arrow keys | Move |
| Click/drag on your character | Paint yourself |
| Color picker | Choose paint color |
| Pose buttons | Change body shape (crouch, flat, spread) |
| Enter | Send chat message |

### Scoring
- Hider survives the round: **+3 points**
- Seeker catches a hider: **+1 point per catch**

### Tips
- Click the **eyedropper** color picker and sample colors from objects near you
- Use **Flat pose** to hide against walls and floors
- **Seekers** must get within 80px and click **Tag player**
- Chat is great for taunting seekers while hiding!

---

## Player Limits
- Minimum: 2 players
- Recommended: 4–8 players
- Maximum: 10 players per room

---

## Tech Stack
- **Backend**: Node.js + Express + Socket.io
- **Frontend**: Vanilla HTML5 Canvas + JavaScript
- No database needed — all state is in memory
