BEGIN;
ALTER TABLE "User" ADD COLUMN     "dId" SERIAL NOT NULL,
ADD COLUMN     "pub" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "showcase" TEXT[] DEFAULT ARRAY[]::TEXT[];

WITH ranks AS (SELECT id, ROW_NUMBER() OVER(ORDER BY at,id) AS n FROM "User")
UPDATE "User" u SET "dId"=r.n FROM ranks r WHERE u.id=r.id;
ALTER TABLE "PriceHistory" ADD COLUMN     "cutPct" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "Bid" (
    "id" TEXT NOT NULL,
    "revId" TEXT NOT NULL,
    "lId" TEXT NOT NULL,
    "uId" TEXT NOT NULL,
    "seller" TEXT NOT NULL,
    "pr" BIGINT NOT NULL,
    "cur" TEXT NOT NULL,
    "counter" BOOLEAN NOT NULL DEFAULT false,
    "until" TIMESTAMP(3) NOT NULL,
    "bp" INTEGER NOT NULL,

    CONSTRAINT "Bid_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Rule" (
    "id" TEXT NOT NULL,
    "uId" TEXT NOT NULL,
    "cId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "bg" TEXT NOT NULL,
    "max" TEXT NOT NULL,
    "pct" INTEGER NOT NULL,

    CONSTRAINT "Rule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Pulse" (
    "id" TEXT NOT NULL,
    "op" TEXT NOT NULL,
    "nId" TEXT NOT NULL,
    "cId" TEXT NOT NULL,
    "cur" TEXT NOT NULL,
    "pr" BIGINT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pulse_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Notice" (
    "id" TEXT NOT NULL,
    "uId" TEXT NOT NULL,
    "nId" TEXT NOT NULL,
    "msg" TEXT NOT NULL,
    "tries" INTEGER NOT NULL DEFAULT 0,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Bid_revId_key" ON "Bid"("revId");

CREATE INDEX "Bid_seller_until_idx" ON "Bid"("seller", "until");

CREATE INDEX "Bid_lId_idx" ON "Bid"("lId");

CREATE UNIQUE INDEX "Bid_uId_lId_key" ON "Bid"("uId", "lId");

CREATE INDEX "Rule_cId_idx" ON "Rule"("cId");

CREATE INDEX "Rule_uId_idx" ON "Rule"("uId");

CREATE INDEX "Pulse_at_idx" ON "Pulse"("at");

CREATE INDEX "Notice_at_idx" ON "Notice"("at");

CREATE UNIQUE INDEX "User_dId_key" ON "User"("dId");

COMMIT;
