// chooses a date of birth in Momento's own calendar, as a person does: year, month, day
export async function pickBirth(page, form, date) {
  const [y, m] = date.split('-').map(Number), pop = page.locator('.mp');
  await form.locator('[name="birthDate"]').click();
  if (!(await pop.locator('.mp-pick').count())) await pop.locator('.mp-title').click();
  while (!(await pop.locator(`[data-n="${y}"]`).count())) await pop.locator(`[data-step="${y < +(await pop.locator('[data-n]').first().getAttribute('data-n')) ? -1 : 1}"]`).click();
  await pop.locator(`[data-n="${y}"]`).click(); await pop.locator(`.is-months [data-n="${m - 1}"]`).click(); await pop.locator(`[data-day="${date}"]`).click();
}
