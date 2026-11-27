-- Fix for M8 stage 3: alert_input_valid compared upazilas.district_id with itself, because the
-- parameter name district_id was shadowed by the column of the same name. An upazila from another
-- district was therefore accepted. Parameters are renamed so every reference is unambiguous.
-- PostgreSQL cannot rename parameters with CREATE OR REPLACE, so the function is dropped first.

DROP FUNCTION IF EXISTS alert_input_valid(text, text, integer, integer, timestamptz);

CREATE FUNCTION alert_input_valid(p_title text, p_body text, p_district_id integer, p_upazila_id integer, p_ends_at timestamptz)
  RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT char_length(btrim(p_title)) BETWEEN 1 AND 120
    AND char_length(btrim(p_body)) BETWEEN 1 AND 1000
    AND EXISTS (SELECT 1 FROM districts d WHERE d.id = p_district_id)
    AND (p_upazila_id IS NULL OR EXISTS (
          SELECT 1 FROM upazilas up WHERE up.id = p_upazila_id AND up.district_id = p_district_id))
    AND (p_ends_at IS NULL OR p_ends_at > now())
$$;

REVOKE ALL ON FUNCTION alert_input_valid(text, text, integer, integer, timestamptz) FROM PUBLIC;
