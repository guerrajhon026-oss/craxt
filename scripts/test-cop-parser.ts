import { parseCopAmount } from "../src/lib/money";
import { extractBalanceFromText } from "../src/lib/extract";

type Case = { input: string; expect: number; bank?: string };

const parseCases: Case[] = [
  // CO
  { input: "$ 100.000,00", expect: 100_000, bank: "CO" },
  { input: "$1.250.500,50", expect: 1_250_500, bank: "CO" },
  { input: "50.000", expect: 50_000, bank: "CO" },
  { input: "COP 2.500.000", expect: 2_500_000, bank: "CO" },
  // Nequi odd commas
  { input: "$ 100,000,00", expect: 100_000, bank: "Nequi" },
  { input: "$100,000,00", expect: 100_000, bank: "Nequi" },
  // US-ish
  { input: "$ 100,000.00", expect: 100_000, bank: "US" },
  { input: "50,000", expect: 50_000, bank: "US" },
  // spaces
  { input: "$ 100 000,00", expect: 100_000, bank: "spaces" },
  { input: "250 000", expect: 250_000, bank: "spaces" },
  // plain / decimals only
  { input: "100000", expect: 100_000 },
  { input: "750000,00", expect: 750_000 },
  { input: "750000.00", expect: 750_000 },
  // OCR mix
  { input: "100.000.00", expect: 100_000, bank: "OCR" },
];

const extractCases: { text: string; expect: number; bank: string }[] = [
  {
    bank: "Nequi",
    expect: 100_000,
    text: `Cuenta de Ahorros\n$ 100,000,00\nTotal $ 100.000,00\nTu plata`,
  },
  {
    bank: "Bancolombia",
    expect: 350_000,
    text: `Bancolombia\nSaldo disponible\n$ 350.000,00\nCuenta de ahorros`,
  },
  {
    bank: "Davivienda",
    expect: 1_200_000,
    text: `Davivienda\nSaldo total\n$ 1.200.000\nDisponible $ 1.200.000,00`,
  },
  {
    bank: "BBVA",
    expect: 85_500,
    text: `BBVA\nDisponible\n$ 85.500,00\nMovimientos`,
  },
  {
    bank: "Daviplata",
    expect: 60_000,
    text: `Daviplata\nTu plata\n$ 60.000\nTotal disponible $ 60.000,00`,
  },
  {
    bank: "Banco de Bogotá",
    expect: 500_000,
    text: `Banco de Bogotá\nSaldo en cuenta\n$ 500.000,00`,
  },
];

let failed = 0;

for (const c of parseCases) {
  const got = parseCopAmount(c.input);
  if (got !== c.expect) {
    failed += 1;
    console.error("PARSE FAIL", c.bank, JSON.stringify(c.input), got, "want", c.expect);
  } else {
    console.log("PARSE OK", c.bank ?? "", JSON.stringify(c.input), "=>", got);
  }
}

for (const c of extractCases) {
  const got = extractBalanceFromText(c.text).amount;
  if (got !== c.expect) {
    failed += 1;
    console.error("EXTRACT FAIL", c.bank, got, "want", c.expect);
  } else {
    console.log("EXTRACT OK", c.bank, "=>", got);
  }
}

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log("\nall multi-bank parser tests passed");
