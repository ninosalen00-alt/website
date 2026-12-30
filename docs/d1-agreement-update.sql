-- Existing databases only. Run once before deployment.
ALTER TABLE riz_bookings ADD COLUMN boothStart TEXT;
