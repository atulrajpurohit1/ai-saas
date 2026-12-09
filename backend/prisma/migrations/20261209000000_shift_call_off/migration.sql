CREATE TABLE "ShiftCallOff" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "shift_id" TEXT NOT NULL,
  "guard_id" TEXT NOT NULL,
  "reason" TEXT,
  "reported_by_id" TEXT NOT NULL,
  "reported_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShiftCallOff_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ShiftCallOff_shift_id_guard_id_key" ON "ShiftCallOff"("shift_id", "guard_id");
CREATE INDEX "ShiftCallOff_tenant_id_reported_at_idx" ON "ShiftCallOff"("tenant_id", "reported_at");
ALTER TABLE "ShiftCallOff" ADD CONSTRAINT "ShiftCallOff_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "Shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShiftCallOff" ADD CONSTRAINT "ShiftCallOff_guard_id_fkey" FOREIGN KEY ("guard_id") REFERENCES "Guard"("id") ON DELETE CASCADE ON UPDATE CASCADE;
