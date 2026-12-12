import { describe, it, expect } from "vitest";
import { parseFireDanger } from "../scripts/lib/firedanger.mjs";

describe("fire danger feed", () => {
  it("reads districts, levels and bans", () => {
    const xml = "<FireDangerMap><District><Name>Greater Hunter</Name><Councils>Cessnock; Maitland</Councils><DangerLevelToday>EXTREME</DangerLevelToday><DangerLevelTomorrow>NO RATING</DangerLevelTomorrow><FireBanToday>Yes</FireBanToday><FireBanTomorrow>No</FireBanTomorrow></District></FireDangerMap>";
    expect(parseFireDanger(xml)).toEqual([{ name: "Greater Hunter", councils: ["Cessnock", "Maitland"], today: 3, tomorrow: 0, banToday: true, banTomorrow: false }]);
  });
});
