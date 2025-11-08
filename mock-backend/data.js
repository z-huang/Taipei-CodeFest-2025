// Keyed by `${route_id}:${gb}`
export const routesByIdGb = {
  '0100000100:0': {
    route_id: '0100000100',
    gb: 0,
    route_name: '1',
    stop_list: [
      '華江站','人壽一村','大理高中','華江派出所','中國時報','捷運龍山寺站','昆明街口','和平中華路口','植物園','建國中學','自來水西分處(寧波)','聯合醫院婦幼院區一','南昌家具街','羅斯福金門街口','羅斯福浦城街口','捷運台電大樓站','台電大樓','捷運公館站','公館','臺灣科技大學','臺大癌醫(基隆路)','基隆長興街口','和平高中','捷運六張犁站(基隆路)','喬治商職','三興國小(臨江街觀光夜市)','吳興街口','世貿中心(莊敬)','景新里','臺北醫學大學','信義國中(莊敬)','吳興國小(莊敬)','松仁路'
    ]
  },
  // Provide another sample route/direction
  '0200000200:1': {
    route_id: '0200000200',
    gb: 1,
    route_name: '202',
    stop_list: ['民生社區','松江南京','行天宮','中山國小','民權西路','圓山','西門']
  }
};

// Plate → route mapping
export const plates = {
  'ABC123': { plate_id: 'ABC123', route_id: '0100000100', gb: 0 },
  'ZZZ999': { plate_id: 'ZZZ999', route_id: '0200000200', gb: 1 }
};

// Generate ETA samples per route/direction to match stop_list length.
// Pattern repeats to fill length for predictable demo values.
const ETA_PATTERN = [-1, -1, 5, 7, 1, -1, 3];
export const etasByIdGb = Object.fromEntries(
  Object.entries(routesByIdGb).map(([key, route]) => {
    const stopCount = route.stop_list?.length || 0;
    const eta = Array.from({ length: stopCount }, (_, i) => ETA_PATTERN[i % ETA_PATTERN.length]);
    return [key, eta];
  })
);


