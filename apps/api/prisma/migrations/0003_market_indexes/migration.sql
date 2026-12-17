CREATE INDEX "Listing_buyer_cur_status_until_idx" ON "Listing"("buyer", "cur", "status", "until");
CREATE INDEX "PriceHistory_at_idx" ON "PriceHistory"("at");
