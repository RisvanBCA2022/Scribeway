# Free image storage

Status: the owner asked for this on 25 December 2026. Firebase Storage stopped working on the free plan, and paying is not an option.

## Decision

New uploads can go to Cloudinary or Firebase. The owner chooses in Site settings, and the choice applies to the next upload without a restart. Cloudinary was picked because it needs no bank card. R2 usually asks for one, Supabase pauses idle projects, and ImageKit gives less storage.

## Rules

- The server holds one secret, `CLOUDINARY_URL`. The settings page only shows whether it is present and the account's cloud name.
- The browser asks the server before each upload. The server checks the person's role and signs one new file name. A signature cannot replace an existing image. Files go straight from the browser to Cloudinary.
- Article images need publishing access. Any signed-in reader can upload a profile photo.
- Cloudinary cannot be selected until the server has the variable. The test button uploads a tiny image with the same signing code and deletes it.
- Saved images keep their addresses when the choice changes. Nothing is moved.
- Displayed copies are resized and compressed to save the monthly allowance and drop hidden photo details such as location. The original stays in the Cloudinary account.

## Limits

A signature cannot cap the file size, so the 8 MB and 2 MB limits are checked in the browser and Cloudinary applies its own plan limit. Google sign-in still uses Firebase and does not depend on this choice.
