-- Scheduling and refund scenarios assign Minh to Yoga and Gym classes.
INSERT INTO coach_sports (coach_id, sport_id)
SELECT DISTINCT 3, sport_id FROM courses WHERE id IN (3, 4, 6)
ON CONFLICT DO NOTHING;
