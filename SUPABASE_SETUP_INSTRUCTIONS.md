# Supabase Database Setup Instructions

## Steps to Create Missing Tables

1. Log in to your Supabase dashboard at https://app.supabase.io/

2. Select your project (or create a new one if needed)

3. Go to the SQL Editor in the left sidebar

4. Copy the contents of the `create_supabase_tables.sql` file

5. Paste it into the SQL editor and click "Run"

This will create all the necessary tables for the AI Prompt Guardian extension.

## Alternative Method: Using Supabase CLI

If you have the Supabase CLI installed, you can run:

```bash
supabase link --project-ref YOUR_PROJECT_ID
supabase db push
```

## Verification

After creating the tables, you can verify they exist by:

1. Going to the Table Editor in the Supabase dashboard
2. Checking that the following tables appear:
   - `pii_events`
   - `document_processing`
   - `security_settings`

## Common Issues

If you still encounter errors:
1. Make sure you're using the service_role key, not the anon key
2. Check that your Supabase project URL is correct
3. Ensure your database is not paused or exceeded its limits