-- =========================================
-- SD CLOSE : PART 1 DATABASE SETUP
-- =========================================

-- 1. STUDENT AND ADMIN PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id)
        ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT DEFAULT '',
    role TEXT NOT NULL DEFAULT 'student'
        CHECK (role IN ('student', 'admin')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. ENABLE ROW LEVEL SECURITY
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 3. SECURE ADMIN CHECK FUNCTION
CREATE OR REPLACE FUNCTION public.is_sdclose_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = (SELECT auth.uid())
          AND role = 'admin'
    );
$$;

-- 4. PROFILE POLICIES
DROP POLICY IF EXISTS "Read own profile"
ON public.profiles;

CREATE POLICY "Read own profile"
ON public.profiles
FOR SELECT
TO authenticated
USING (
    id = (SELECT auth.uid())
    OR public.is_sdclose_admin()
);

-- 5. NEW USER PROFILE AUTOMATICALLY CREATED
CREATE OR REPLACE FUNCTION public.handle_sdclose_signup()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles
    (id, email, full_name, role)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(
            NEW.raw_user_meta_data ->> 'full_name',
            ''
        ),
        'student'
    );

    RETURN NEW;
END;
$$;

-- 6. SIGNUP TRIGGER
DROP TRIGGER IF EXISTS sdclose_signup_trigger
ON auth.users;

CREATE TRIGGER sdclose_signup_trigger
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_sdclose_signup();

-- 7. ADMIN READ ACCESS
DROP POLICY IF EXISTS "Admin read all profiles"
ON public.profiles;

CREATE POLICY "Admin read all profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (public.is_sdclose_admin());

-- =========================================
-- DATABASE SETUP COMPLETE
-- =========================================
