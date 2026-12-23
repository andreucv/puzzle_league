import { expect, test, runSeed } from "../fixtures";
import { gotoHydrated } from "../utils/navigation";
import type seed from "./seed";

type LeagueTestData = Awaited<ReturnType<typeof seed>>;

test("admin starts a league, backfills last year, and the public standings follow privacy choices", async ({
    adminPage,
    organizerPage,
    actor,
    page,
}) => {
    test.setTimeout(90_000);
    const { year, winner, anonymous, third, lastYear, thisYear } =
        await runSeed<LeagueTestData>(import.meta.url);
    const rows = page.getByTestId("league-standing-row");
    let leagueId = "";

    await test.step("admin creates the league and this year is calculated", async () => {
        await gotoHydrated(adminPage, "/admin/leagues/new");
        await adminPage
            .getByTestId("admin-league-territory")
            .selectOption("ES-ML");
        await adminPage.getByTestId("admin-league-save").click();
        await expect(
            adminPage.getByTestId("admin-league-season"),
        ).toBeVisible();
        leagueId = new URL(adminPage.url()).pathname.split("/").pop()!;

        await gotoHydrated(page, "/leagues");
        await page
            .getByTestId("league-card")
            .filter({ hasText: "Melilla" })
            .click();
        await expect(rows).toHaveCount(3);
        await expect(rows.nth(0)).toContainText(winner.name);
        await expect(rows.nth(0)).toContainText("66");
        await expect(page.getByTestId("league-competition")).toContainText(
            thisYear.name,
        );
    });

    await test.step("admin calculates last year, which was already closed", async () => {
        await adminPage
            .getByTestId("admin-league-season-select")
            .selectOption(String(year - 1));
        adminPage.once("dialog", (dialog) => dialog.accept());
        await adminPage.getByTestId("admin-league-backfill").click();
        await expect(
            adminPage.getByTestId("admin-league-competitions"),
        ).toContainText(lastYear.name);

        await gotoHydrated(page, `/leagues/${leagueId}?season=${year - 1}`);
        await expect(page.getByTestId("league-season-final")).toBeVisible();
        await expect(rows).toHaveCount(3);
        await expect(page.getByTestId("league-past-seasons")).toContainText(
            winner.name,
        );
    });

    await test.step("someone who hides their results is anonymous", async () => {
        await gotoHydrated(page, `/leagues/${leagueId}?season=${year}`);
        await expect(rows.nth(1)).toContainText("Anonymous");
        const html = await page.content();
        expect(html).not.toContain(anonymous.name);
        expect(html).not.toContain(anonymous.id);
    });

    const participant = await actor(third);

    await test.step("a participant sees their points in each competition, a visitor does not", async () => {
        await expect(page.getByTestId("league-result")).toHaveCount(0);

        await gotoHydrated(participant, `/leagues/${leagueId}?season=${year}`);
        await participant.getByTestId("league-tab-competitions").click();
        // 6 attendance points + 60 - 10 minutes behind the winner
        await expect(
            participant.getByTestId("league-competition-points"),
        ).toContainText("56");
        await expect(participant.getByTestId("league-result")).toBeVisible();
        await expect(participant.getByTestId("league-result")).toContainText(
            "50",
        );
    });

    await test.step("a participant hides from the league in their profile and comes back", async () => {
        const profile = participant;
        await gotoHydrated(profile, "/profile");
        await profile.getByTestId("profile-league-toggle").click();
        await expect(profile.getByTestId("profile-league-row")).toHaveAttribute(
            "data-hidden",
            "true",
        );

        await gotoHydrated(page, `/leagues/${leagueId}?season=${year}`);
        await expect(rows).toHaveCount(2);

        await profile.getByTestId("profile-league-toggle").click();
        await expect(profile.getByTestId("profile-league-row")).toHaveAttribute(
            "data-hidden",
            "false",
        );
        await gotoHydrated(page, `/leagues/${leagueId}?season=${year}`);
        await expect(rows).toHaveCount(3);
    });

    await test.step("the admin exclusion reason only reaches the organizer", async () => {
        await gotoHydrated(adminPage, `/admin/leagues/${leagueId}`);
        await adminPage.getByTestId("admin-league-exclude").click();
        await adminPage
            .getByTestId("admin-league-exclude-reason")
            .fill("Private reason");
        await adminPage.getByTestId("admin-league-exclude-confirm").click();
        await expect(
            adminPage.getByTestId("admin-league-competitions"),
        ).toContainText("Private reason");

        const detailsUrl = `/competitions/competition_details/${thisYear.id}`;
        await gotoHydrated(organizerPage, detailsUrl);
        await expect(
            organizerPage.getByTestId("counts-in-chip"),
        ).toHaveAttribute("data-status", "EXCLUDED");
        const response = await page.request.get(`${detailsUrl}/__data.json`);
        expect(response.ok()).toBe(true);
        expect(await response.text()).not.toContain("Private reason");

        await gotoHydrated(page, `/leagues/${leagueId}?season=${year}`);
        await expect(page.getByTestId("league-standings-empty")).toBeVisible();
    });

    await test.step("the guide linked from the leagues pages exists", async () => {
        await gotoHydrated(page, "/how-it-works/leagues#territorial-leagues");
        await expect(page.locator("#territorial-leagues")).toBeVisible();
        await expect(page.getByTestId("scoring-rules")).toContainText("60");
    });
});
