# Lapangan Senja — Final Kampung

[![competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Albertard/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Albertard/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Entry untuk bounty [make.fun — Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600).

## Premis

Final kampung di bawah langit senja: tim **Merah** (kamu) melawan tim **Biru**
(AI), 5 lawan 5 di satu lapangan. Rebut bola, oper ke teman yang bebas,
tembak ke gawang — dua babak, 60 detik tiap babak, lalu peluit FULL TIME.
Penonton di tribun ikut bersorak setiap kali bola melewati garis gawang.

## Cara main

- **WASD / panah** — gerakkan pemain bertanda panah kuning (yang paling dekat
  dengan bola; kontrol berpindah otomatis saat bola direbut).
- **Spasi** — tendang ke arah gerak, atau ke arah mouse. Dekat gawang jadi
  tembakan keras yang bolanya naik; jauh dari gawang jadi operan.
- **Shift** — sprint (menguras stamina; bar hijau di bawah pemain aktif).
- **Klik** — arahkan tendangan ke titik itu, atau klik pemain Merah untuk
  mengendalikannya. **Tab / Q** — ganti pemain aktif.
- **P** — jeda, **R** — main lagi setelah FULL TIME, **M** — bisu.

## Mekanik

- Bola berfisika: gesekan rumput, pantul di garis lapangan, tembakan keras
  naik lalu jatuh kembali.
- AI Biru mengejar bola, merebut, mengoper ke teman yang bebas, dan menembak
  ke sudut jauh dari kiper; kiper menjaga gawang dan menyerbu saat bola
  mengancam.
- Setelah gol: selebrasi, penonton melompat, lalu kick-off ulang untuk tim
  yang kebobolan. Babak kedua dimulai setelah jeda babak pertama.
- Suara peluit dan sorakan dibuat dengan WebAudio oscillator — tanpa file
  suara, tanpa request jaringan.

## Menjalankan

```sh
node serve.ts
# buka http://localhost:8080
```

Game murni file statis di `game/` (HTML + modul ES, tanpa library, tanpa
build step). Screenshot deterministik: `?shot=start|play|goal|end&seed=7`.
