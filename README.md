# PMC Training

Android-app die een melding geeft zodra de status van de BMX-training bij PMC Cycling Zonhoven verandert. Er hoort ook een widget voor je startscherm bij.

**[Download de laatste versie (.apk)](https://github.com/tclaes/pmc-training/raw/main/download/pmc-training.apk)**

Dit is geen officiële app van de club. De status komt van [pmccycling.be/verkeerslicht](https://pmccycling.be/verkeerslicht).

## Installeren

1. Open de downloadlink hierboven op je Android-telefoon en open het bestand.
2. Vraagt Android of je apps uit deze bron wilt toestaan? Sta het toe en tik op Installeren.
3. Waarschuwt Play Protect dat het de app niet kent? Kies om toch te installeren. De app staat niet in de Play Store.
4. Open de app en sta meldingen toe. Onderaan kies je je groepen en zet je de widget op je startscherm.

Een nieuwe versie installeer je op dezelfde manier over de oude heen.

## Hoe het werkt

Een Supabase-functie leest elke tien minuten de clubsite, vanaf 17:00 tot de laatste training begint. Verandert de status, dan gaat er via Firebase een melding naar elke telefoon.

- `download`: de laatste apk.
- `app`: de Android-app (Expo).
- `supabase/functions/check-status`: leest de site, bewaart de status en verstuurt meldingen. De regels staan in `logic.ts`.
- `supabase/migrations`: de database en het schema van tien minuten.

## Zelf bouwen

```sh
npx tsx --test supabase/tests/*.test.ts
cd app && npm install && npx tsc --noEmit
npx expo run:android
```

Je hebt een eigen Firebase-project nodig: zet `google-services.json` in `app/` en de sleutel van het serviceaccount als geheim `FIREBASE_SERVICE_ACCOUNT` in Supabase. Zet geen van beide in deze repository.
