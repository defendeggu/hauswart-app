import { test, expect } from "@playwright/test";
import { FAMILIE_A, login } from "./helpers";

test("mehrere Tätigkeiten auf einmal erfassen", async ({ page }) => {
  await login(page, FAMILIE_A.username, FAMILIE_A.password);

  await page.getByRole("button", { name: "Laub rechen" }).click();
  await page.getByRole("button", { name: "Unkraut jäten" }).click();
  await page.getByRole("button", { name: "Verpflegung" }).click();

  await page.getByRole("region", { name: "Laub rechen" }).getByRole("button", { name: "2 h", exact: true }).click();
  await page.getByRole("region", { name: "Unkraut jäten" }).getByRole("button", { name: "1 h", exact: true }).click();
  await page.getByRole("region", { name: "Verpflegung" }).getByLabel("Betrag in CHF").fill("8.50");

  await page.getByRole("button", { name: "3 Einträge speichern" }).click();
  await expect(page.getByText("3 Einträge gespeichert.")).toBeVisible();

  await page.getByRole("link", { name: "Meine Einträge" }).click();
  await expect(page.getByText("Unkraut jäten").first()).toBeVisible();
  await expect(page.getByText("CHF 8.50").first()).toBeVisible();
});
