-- Photos whose GPS block had no coordinates were saved with NaN instead of no location.
UPDATE "submissions" SET "lat" = NULL, "lng" = NULL WHERE "lat" = 'NaN'::real OR "lng" = 'NaN'::real;
