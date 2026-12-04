-- Transacción del contrato Soroban bolsa-fondo que replica cada bolsa, aporte, pago y aprobación.
ALTER TABLE "bolsas" ADD COLUMN "contrato_tx" TEXT;
ALTER TABLE "aportes" ADD COLUMN "contrato_tx" TEXT;
ALTER TABLE "pagos" ADD COLUMN "contrato_tx" TEXT;
ALTER TABLE "aprobaciones" ADD COLUMN "contrato_tx" TEXT;
