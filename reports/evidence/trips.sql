WITH sample AS (
 SELECT t.id FROM trips t JOIN trip_members m ON m.id=t.owner_member_id JOIN users u ON u.id=m.user_id
 LEFT JOIN account_credentials a ON a.user_id=u.id
 WHERE t.created_at >= '2026-12-23 17:00:00+00' AND t.created_at < '2026-12-25 01:48:29+00'
 AND t.name !~* '^(qa|test|demo)' AND u.display_name !~* '^(qa|test|demo)' AND coalesce(a.email,'') !~* '@example[.](org|com|net)$'
)
SELECT count(*) AS trips,
 count(*) FILTER (WHERE EXISTS (SELECT FROM itinerary_stops s WHERE s.trip_id=t.id AND s.created_at < '2026-12-25 01:48:29+00' AND s.deleted_at IS NULL)) AS with_stops,
 count(*) FILTER (WHERE EXISTS (SELECT FROM expenses e WHERE e.trip_id=t.id AND e.created_at < '2026-12-25 01:48:29+00' AND e.deleted_at IS NULL)) AS with_expenses,
 count(*) FILTER (WHERE (SELECT count(*) FROM trip_members m WHERE m.trip_id=t.id AND m.joined_at < '2026-12-25 01:48:29+00' AND (m.left_at IS NULL OR m.left_at >= '2026-12-25 01:48:29+00'))>1) AS shared
 FROM sample t;
