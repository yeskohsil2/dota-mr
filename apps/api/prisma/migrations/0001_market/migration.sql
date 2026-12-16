CREATE TYPE "State" AS ENUM ('DRAFT', 'LISTED', 'RESERVED', 'SOLD', 'CANCELLED', 'FROZEN');

CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "photo" TEXT,
    "ntf" BOOLEAN NOT NULL DEFAULT true,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Wallet" (
    "uId" TEXT NOT NULL,
    "address" TEXT NOT NULL,

    CONSTRAINT "Wallet_pkey" PRIMARY KEY ("uId")
);

CREATE TABLE "Collection" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Collection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Nft" (
    "id" TEXT NOT NULL,
    "cId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'HELD',
    "msg" INTEGER,
    "attr" JSONB NOT NULL,
    "img" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Nft_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Listing" (
    "id" TEXT NOT NULL,
    "nId" TEXT NOT NULL,
    "cId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "pr" BIGINT NOT NULL,
    "cur" TEXT NOT NULL,
    "status" "State" NOT NULL DEFAULT 'DRAFT',
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "until" TIMESTAMP(3),
    "buyer" TEXT,
    "bp" INTEGER,

    CONSTRAINT "Listing_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "uId" TEXT NOT NULL,
    "op" TEXT NOT NULL,
    "body" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LedgerEntry" (
    "id" BIGSERIAL NOT NULL,
    "uId" TEXT NOT NULL,
    "cur" TEXT NOT NULL,
    "amt" BIGINT NOT NULL,
    "oId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Withdrawal" (
    "id" TEXT NOT NULL,
    "nId" TEXT NOT NULL,
    "uId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "charge" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Withdrawal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Deposit" (
    "id" TEXT NOT NULL,
    "uId" TEXT NOT NULL,
    "amt" BIGINT NOT NULL,
    "address" TEXT NOT NULL,
    "hash" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Deposit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Favorite" (
    "uId" TEXT NOT NULL,
    "nId" TEXT NOT NULL,

    CONSTRAINT "Favorite_pkey" PRIMARY KEY ("uId","nId")
);

CREATE TABLE "Offer" (
    "id" TEXT NOT NULL,
    "uId" TEXT NOT NULL,
    "lId" TEXT NOT NULL,
    "pr" BIGINT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Offer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PriceHistory" (
    "id" TEXT NOT NULL,
    "nId" TEXT NOT NULL,
    "cId" TEXT NOT NULL,
    "buyer" TEXT NOT NULL,
    "seller" TEXT NOT NULL,
    "pr" BIGINT NOT NULL,
    "cur" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Setting" (
    "id" TEXT NOT NULL,
    "bp" INTEGER NOT NULL DEFAULT 500,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Cash" (
    "id" TEXT NOT NULL,
    "uId" TEXT NOT NULL,
    "amt" BIGINT NOT NULL,
    "address" TEXT NOT NULL,
    "hash" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cash_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Charge" (
    "id" TEXT NOT NULL,
    "oId" TEXT NOT NULL,
    "uId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Charge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Wallet_address_key" ON "Wallet"("address");

CREATE INDEX "Nft_ownerId_status_idx" ON "Nft"("ownerId", "status");

CREATE INDEX "Listing_cId_pr_status_idx" ON "Listing"("cId", "pr", "status");

CREATE INDEX "Listing_ownerId_status_idx" ON "Listing"("ownerId", "status");

CREATE INDEX "Listing_at_idx" ON "Listing"("at");

CREATE INDEX "Order_uId_at_idx" ON "Order"("uId", "at");

CREATE INDEX "LedgerEntry_uId_cur_idx" ON "LedgerEntry"("uId", "cur");

CREATE INDEX "LedgerEntry_oId_idx" ON "LedgerEntry"("oId");

CREATE INDEX "LedgerEntry_at_idx" ON "LedgerEntry"("at");

CREATE UNIQUE INDEX "Withdrawal_charge_key" ON "Withdrawal"("charge");

CREATE INDEX "Withdrawal_uId_at_idx" ON "Withdrawal"("uId", "at");

CREATE UNIQUE INDEX "Deposit_hash_key" ON "Deposit"("hash");

CREATE INDEX "Deposit_uId_at_idx" ON "Deposit"("uId", "at");

CREATE UNIQUE INDEX "Offer_uId_lId_key" ON "Offer"("uId", "lId");

CREATE INDEX "PriceHistory_nId_at_idx" ON "PriceHistory"("nId", "at");

CREATE INDEX "PriceHistory_cId_at_idx" ON "PriceHistory"("cId", "at");

CREATE UNIQUE INDEX "Cash_hash_key" ON "Cash"("hash");

CREATE INDEX "Cash_uId_at_idx" ON "Cash"("uId", "at");

CREATE UNIQUE INDEX "Charge_oId_key" ON "Charge"("oId");

CREATE UNIQUE INDEX "active_lot" ON "Listing" ("nId") WHERE "status" IN ('LISTED','RESERVED','FROZEN');
ALTER TABLE "Listing" ADD CONSTRAINT "positive_price" CHECK (pr>0 AND cur IN ('XTR','TON'));
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "valid_line" CHECK (amt<>0 AND cur IN ('XTR','TON'));
CREATE FUNCTION check_pair() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 IF (SELECT sum(amt) FROM "LedgerEntry" WHERE "oId"=NEW."oId" AND cur=NEW.cur)<>0 THEN
 RAISE EXCEPTION 'Unbalanced order';
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER balanced AFTER INSERT ON "LedgerEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_pair();
CREATE FUNCTION immutable() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Immutable ledger';
END $$;
CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON "LedgerEntry" FOR EACH ROW EXECUTE FUNCTION immutable();
