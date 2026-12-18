# Staff accounts and roles

Everyone signs in with their **e-mail address and a one-time code** (Supabase Email OTP).
New sign-ups always get the `student` role; the browser can never choose a role.

| Role | Can do |
|---|---|
| `student` | Student dashboard: own courses, timetable, assignments, materials, attendance, results, fees |
| `faculty` (teacher) | Teacher portal: only their own batches and students |
| `admin` | Admin Panel: website CMS and all academic records |
| `super_admin` | Same as admin; reserve for the platform owner |

## 1. Create the first administrator (once)

1. Open the website and register at `/register` with the administrator's Gmail address.
2. In Supabase > SQL Editor run (replace the e-mail):

```sql
UPDATE public.profiles SET role = 'super_admin'
WHERE email = 'owner@gmail.com';
```

3. Sign out and sign in again. You will land on `/admin`.

## 2. Add teachers and other staff (from the Admin Panel)

- **Admin > Teachers > Add teacher** creates the login directly. This needs
  `SUPABASE_SERVICE_ROLE_KEY` set on the server (Vercel environment variable).
- Without that key: ask the teacher to register at `/register`, then use
  **Admin > Teachers > Make an existing user a teacher** with their e-mail.
- Admins can also make a teacher an admin, or deactivate an account. Admins cannot change
  their own role or deactivate themselves (prevents lock-outs).

Use least privilege: `faculty` for teaching staff, `admin` only for office administrators.
