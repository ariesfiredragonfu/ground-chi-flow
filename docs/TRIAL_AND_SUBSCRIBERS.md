# Free trial and subscribers

**Status: built, switched off.** The app is free during beta. Nothing here runs until a paid launch date is set.

## How it behaves once it's on

| Who | What they get |
|---|---|
| Anyone, first 14 days | Everything, with "N days left" on the Dashboard |
| Beta testers who joined earlier | A full 14 days counted from launch day |
| On the subscriber list | Everything |
| Trial over, not on the list | "Your free trial has ended" on every tab except Resources |
| Admin account | Everything |
| Subscriber check fails (offline, outage) | Let in, so a paying customer is never locked out by our outage |
| Firebase missing from the build | Let in, because nobody could sign in to subscribe |

The clock starts at account creation or first use on the device, whichever is earlier. Clearing browser data
resets a guest's clock. The check runs in the app, so a determined person can get around it.

## Turn it on (Chris only)

1. Publish the Firestore rule below, and test it with one real subscriber email.
2. Set `EXPO_PUBLIC_PAID_PLANS_START=YYYY-MM-DD` in the website build's `.env` step (both workflows that build
   `/gcf/`), then redeploy. The beta wording changes to trial wording on that same date.
3. To turn it off, remove the variable and redeploy.

Before charging anyone: privacy policy and terms links, and someone checking Stripe for new subscribers daily.

## The subscriber list

Firestore collection `subscribers`. Document ID = the customer's checkout email **in lowercase**.

| Field | Type | Meaning |
|---|---|---|
| `active` | boolean | `true` = paid |
| `activeUntil` | string, optional | Last paid day as `YYYY-MM-DD`. Set this when someone cancels. |

- **New payment:** add a document with `active: true`.
- **Cancellation:** set `activeUntil` to the end of the period they paid for.

Rule to add in Firebase Console → Firestore → Rules, inside `match /databases/{database}/documents`:

```
match /subscribers/{email} {
  allow get: if request.auth != null
    && request.auth.token.email != null
    && email == request.auth.token.email.lower();
  allow list, write: if false;  // add people in the Console
}
```

**Known gap:** the app doesn't verify email addresses, so someone could sign up with a subscriber's address before
they do. The real subscriber can take the account back with "Forgot password?".

## Test it locally

`EXPO_PUBLIC_PAID_PLANS_START=2026-01-01 npx expo export --platform web` with Firebase values in `.env`.
Set `trial_first_used_at` in the browser's local storage to an old date to see the ended screen.
