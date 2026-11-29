-- Every listing gets its short code (the "7K3Q9" in /a/7K3Q9 and in friendly item addresses)
-- when it's created, instead of on first share. Same alphabet as src/lib/short-code.ts:
-- Crockford-style base32 without I, L, O or U.
CREATE OR REPLACE FUNCTION public.new_listing_short_code() RETURNS text
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  candidate text;
BEGIN
  FOR attempt IN 1..20 LOOP
    candidate := '';
    FOR i IN 1..5 LOOP
      candidate := candidate || substr(alphabet, 1 + floor(random() * 32)::int, 1);
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM public.listings WHERE short_code = candidate) THEN
      RETURN candidate;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'could not find a free listing short code';
END;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.listings_assign_short_code() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.short_code IS NULL THEN
    NEW.short_code := public.new_listing_short_code();
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER listings_assign_short_code BEFORE INSERT ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.listings_assign_short_code();--> statement-breakpoint
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT id FROM public.listings WHERE short_code IS NULL LOOP
    UPDATE public.listings SET short_code = public.new_listing_short_code() WHERE id = r.id;
  END LOOP;
END;
$$;
