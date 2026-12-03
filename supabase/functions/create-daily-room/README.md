# Daily room Edge Function

Deploy with Supabase CLI:

```sh
supabase functions deploy create-daily-room --no-verify-jwt
supabase secrets set DAILY_API_KEY=your_daily_api_key
```

The function validates the caller's Supabase access token itself, verifies that the caller is the appointment's employee or expert, creates a private Daily room, stores its URL in `appointments.meeting_url`, and returns a short-lived meeting token for that authorized participant. Deploy the function after any changes; clients must open the room with the returned token.

The `appointments` table must have `meeting_provider`, `meeting_url`, and `meeting_space_name` columns. The application already selects this room-name column.

The Daily API key must only be stored as a Supabase Edge Function secret. Never put it in Angular environment files.
