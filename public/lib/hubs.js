// Suburbs that hold one of Melbourne's big shopping and business centres, as the state names them: Plan Melbourne
// 2017–2050's Central City and its nine Metropolitan Activity Centres. Crime rates are per resident, but incidents
// involving the shoppers, workers and visitors these centres draw are counted too, so their rates run high.
// The label is the plan's, not our judgement; these suburbs include homes as well.
// Outside Melbourne, the centres of the three cities the Victoria Planning Provisions (clause 11.01) name as
// Major regional cities: Ballarat, Bendigo and Geelong.
export const HUB_SOURCE = {
  name: 'Plan Melbourne 2017–2050, Outcome 1 (Victorian Government)',
  url: 'https://www.planning.vic.gov.au/__data/assets/pdf_file/0027/628416/plan-melbourne-outcome-1.pdf',
};
export const HUB_SOURCE_REGIONAL = {
  name: 'Victoria Planning Provisions, clause 11.01',
  url: 'https://planning-schemes.app.planning.vic.gov.au/Victoria%20Planning%20Provisions/ordinance/11.01',
};
// Suburb id -> the centre's name in the plan. Fountain Gate–Narre Warren sits in the suburb of Narre Warren.
export const HUBS = {
  'vic/melbourne': 'Central City', 'vic/docklands': 'Central City', 'vic/southbank': 'Central City',
  'vic/box-hill': 'Box Hill', 'vic/broadmeadows': 'Broadmeadows', 'vic/dandenong': 'Dandenong', 'vic/epping': 'Epping',
  'vic/footscray': 'Footscray', 'vic/narre-warren': 'Fountain Gate–Narre Warren', 'vic/frankston': 'Frankston',
  'vic/ringwood': 'Ringwood', 'vic/sunshine': 'Sunshine',
  'vic/geelong': 'Central Geelong', 'vic/ballarat-central': 'Ballarat', 'vic/bendigo': 'Bendigo',
};
export const isHub = (id) => Object.hasOwn(HUBS, id);
