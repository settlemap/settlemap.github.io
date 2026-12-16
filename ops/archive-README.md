# SettleMap Victoria data archive

Written by the site's update workflow. Nothing here is edited by hand.

- `records/<name>/<YYYY-MM-DD>.json`: our own records, one copy a day. These exist nowhere else:
  - `dz-history-vic`: every train and tram notice PTV posted, with when it was first and last seen.
  - `air-history-vic`: each EPA air site's daily PM2.5 (last 24-hour average of the day).
  - `punctuality-vic`, `punctuality-lines-vic`: our count of how late Melbourne trains, trams and buses ran.
- `monthly/<name>/<YYYY-MM>.json`: the first copy each month of the government data the site reads
  (liquor licences, poker machine losses, EPA priority sites, bay beach samples, train and tram notices,
  fire danger, EPA air readings), so changes over the years can be seen.

Sources: Transport Victoria / PTV, EPA Victoria, Liquor Control Victoria, VGCCC, CFA (CC BY 4.0,
© State Government of Victoria). Our records are derived from those sources under the same licence.
