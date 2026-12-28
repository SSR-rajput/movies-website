# 🎬 Film Adda — Movies Website (Render par deploy)

Professional movies website: Indian Cinema, Hollywood, Horror aur Classics —
har movie ka poster, kahani, director, cast, runtime aur **trailer page ke
andar hi** chalta hai (YouTube par redirect nahi hota). Nayi movies
**auto-update** se apne aap judti rehti hain.

## Isme kya-kya hai

- **64 movies** pehle se (seed.json) — data Wikipedia se liya gaya hai
- **Auto-update:** server shuru hone par aur har 12 ghante me Wikipedia se
  sabse nayi Hindi / Hollywood / Horror movies dhoondh kar jod deta hai.
  Nayi movies "🆕 Nayi Movies" section me **NAYI** badge ke saath dikhti hain.
  Footer me "Abhi nayi movies check karo" button bhi hai.
- **Search:** catalog ke andar turant; catalog me na mile to Wikipedia se
  live dhoondh kar laata hai (jaise koi nayi movie ka naam likho).
- **Trailer page ke andar:** pehle Internet Archive se direct video file
  (jaise Dune: Part Two), warna official trailer ka embedded player page ke
  andar hi (jaise Stree 2). Ek hi bada play button hai — "YouTube par dekho"
  wala koi button nahi hai.
- **Watchlist, "Dekh li" aur star rating** — ye har visitor ke apne browser
  me save hota hai (localStorage).
- Professional header (marquee bulbs, Auto-update ON badge) aur footer,
  dark cinema theme, mobile-friendly.

## Trailer ke baare me sach baat

Har movie ka trailer page ke andar chalana hamesha mumkin nahi hota:
kuch Hindi movies ki direct video file Internet Archive par nahi milti, to
unka official trailer embedded player me chalta hai — ye bhi page ke andar
hi hai, redirect nahi. Agar kisi movie ka na direct file mile na embed
allowed ho, to page par "trailer abhi uplabdh nahi hai" aur dobara try ka
button dikhta hai. Koi jhootha vaada nahi hai ki har trailer har haal me
chalega — lekin redirect kabhi nahi hoga.

## Deploy kaise karein (Render free)

1. GitHub par naya repo banao — naam **`movies-website`**, **Public** rakho.
2. Is folder ki saari files us repo me upload kar do
   (`server.js`, `seed.json`, `package.json`, `render.yaml`,
   `public/index.html`, `README.md`).
3. [render.com](https://render.com) par login karo (GitHub se connect hai to wahi use karo).
4. **New + → Blueprint** dabao.
5. "Public Git repository" wale box me repo ka link daalo:
   `https://github.com/SSR-rajput/movies-website` — phir **Continue**.
6. **Blueprint Name** me `movies-website` likho, Branch `main`,
   Blueprint Path `render.yaml` rehne do.
7. **Deploy Blueprint** dabao. 2–5 minute me website live ho jayegi:
   **https://movies-website.onrender.com**
   (agar ye naam kisi aur ne le rakha ho to Render thoda alag link dega,
   screen par dikh jayega).

## Dhyaan rahe (free plan ki baatein)

- **Pehli baar khulne me 30–60 second** lag sakte hain — free server
  15 minute khaali rehne par so jata hai, pehla visitor use jagata hai.
  Uske baad website tez chalti hai.
- **Data hamesha ke liye save nahi rehta:** auto-update se judi nayi movies
  `cache.json` me rehti hain; server restart/redeploy par ye file saaf ho
  sakti hai. Koi nuksaan nahi — auto-update dobara chal kar nayi movies
  phir se jod dega, aur 64 movies wala catalog hamesha rahega.
- Watchlist/rating visitor ke browser me rehti hai, server par nahi —
  dusre phone par wahi watchlist nahi dikhegi.

## Local par chalana (test ke liye)

```
npm start
```

Phir browser me `http://localhost:3000` kholo. Koi npm package install
karne ki zaroorat nahi — sirf Node.js 18 ya usse naya chahiye.
Catalog dobara banana ho to `node tools/build-seed.js` chalao
(Wikipedia se taaza poster/kahani la dega).
