-- IncidentIQ PostgreSQL Initialization Script
-- Extensions for UUIDs and AI Vector Embeddings

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "vector";

-- Verify extensions
DO $$
BEGIN
  RAISE NOTICE 'IncidentIQ Database initialized successfully with uuid-ossp and pgvector extensions';
END $$;
