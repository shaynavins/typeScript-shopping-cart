# LYNQ Generated Branch QA

This branch was wired by LYNQ. Run these checks before merging.

## Runtime

- Generated backend URL: `http://localhost:3002`
- LYNQ project ID: `18b36c1f-37f9-4c62-9904-d7a4a6ea349a`

## Browser QA

1. Start the generated backend with its project `DATABASE_URL`.
2. Start this frontend branch.
3. Open the app and hard refresh.
4. Sign up or log in if the UI has auth.
5. Create one record through the UI.
6. Refresh the page.
7. Confirm the record still appears.
8. Open the LYNQ database viewer for this project and confirm the row exists.

## Semantic App Graph

- Confidence: `0.7`
- Services: `database`, `auth`, `storage`
- Entities: `CartItem`, `Product`

### Required End-to-End Scenarios

1. Sign up, log in, refresh session, and verify project-scoped data isolation - expected persistence: `auth.users`

### Observed Actions

- `create` app via `open cart` (src/components/Navbar.tsx:16)
- `create` app via `() => increase quantity(id)` (src/components/StoreItem.tsx:31)
- `create` app via `() => decrease quantity(id)` (src/components/StoreItem.tsx:35)
- `create` app via `() => increase quantity(id)` (src/components/StoreItem.tsx:39)
- `create` app via `() => remove from cart(id)` (src/components/StoreItem.tsx:41)
- `create` app via `() => remove from cart(item.id)` (src/components/CartItem.tsx:28)


## Migration Coverage

LYNQ generated compatibility shims for:

- direct `fetch('/api/...')` and axios/client calls
- React auth provider injection
- plain HTML browser SDK injection
- localStorage product/listing workflows
- Supabase `createClient().from(...)` and auth calls
- Firebase Firestore/Auth calls
- Next.js/Remix server loaders/actions through `src/generated/LynqServerClient.ts`

If a UI still writes only to browser storage, search for `localStorage.setItem`, `mockData`, `seedData`, `supabase.from`, or `addDoc` and route it through the generated clients.
