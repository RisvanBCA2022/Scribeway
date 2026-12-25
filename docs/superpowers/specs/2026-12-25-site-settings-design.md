# Owner and site settings in the database: phase 4

Status: the owner asked for this phase on 25 December 2026, limited to moving existing values. New accounts still need the owner's approval to write.

## What moves

One `Site` record holds the owner's email, site name, short description, About text, contact email, privacy and terms links, and the readership switch. The owner edits everything except the owner email under Dashboard, Site settings. Changes apply without a rebuild.

## Owner access

- On first start the record is created with `OWNER_EMAIL`, or the existing owner address when that is not set.
- A missing owner value always falls back to that same address, so an incomplete record cannot lock the owner out.
- Owner rights still need a verified Google sign-in for that address. The record alone grants nothing.
- The screen shows the owner email but cannot change it, and the public settings response leaves it out. Changing owner is a database operation until there is a proper transfer flow.

## First start

The contact, policy links and readership switch are copied from the environment settings used until now. After that the database copy is the one in use, and the old settings are ignored.

## Limits

- `storage.rules` runs on Firebase and cannot read this database. It still names the owner for direct cover uploads.
- Secrets, the public address and Firebase identifiers stay in the environment.
- Several servers pick up a change within a minute.

## Not included

Public site creation, more than one site, payments, ownership transfer, logo or colour settings.
