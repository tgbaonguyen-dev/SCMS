BEGIN;
CREATE TABLE support_ticket_images (
    ticket_id integer NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    position integer NOT NULL CHECK (position BETWEEN 1 AND 3),
    content_type text NOT NULL CHECK (content_type IN ('image/jpeg','image/png','image/webp')),
    content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 5242880),
    PRIMARY KEY (ticket_id, position)
);

CREATE UNIQUE INDEX uq_refund_reference_day
    ON refund_records (transfer_date, upper(btrim(reference_code)));
COMMIT;
