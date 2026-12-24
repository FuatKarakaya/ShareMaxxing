-- Store provider checkout tokens issued for each payment attempt so callbacks
-- verify token ownership before mutating payment state (F-05).
ALTER TABLE payments
  ADD COLUMN checkout_tokens TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
