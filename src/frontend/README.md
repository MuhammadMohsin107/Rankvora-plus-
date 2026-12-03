# src/frontend — everything the screens use

The pages themselves are in `src/app`. They use the code in these folders:

| Folder | What is in it |
|---|---|
| `components/` | App shell, shared UI parts and charts |
| `features/` | One folder per module, such as audit, fixes, monitoring or comparison |
| `services/` | Reads demo data for the pages |
| `demo/` | Demo records |
| `demo-state/` | Browser-side state for simulated actions |
| `lib/` | Helpers |
| `types/` | Types used by the screens |

Rule (`npm run lint` checks it): frontend code must not import `src/backend` or `workers`.
Anything both sides need goes in `src/shared`.
