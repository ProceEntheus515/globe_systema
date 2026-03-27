const DNS_QUERY_TYPES = ['A', 'AAAA', 'MX', 'TXT', 'NS'];
const DNS_TTL_BY_TYPE_MS = {
  A: 7800,
  AAAA: 8200,
  MX: 9200,
  TXT: 7000,
  NS: 9800
};

const DNS_ROOT_NODES = [
  { id: 'root-a', label: 'A.ROOT', lat: 39.0, lng: -77.4 },
  { id: 'root-k', label: 'K.ROOT', lat: 37.4, lng: -122.1 },
  { id: 'root-l', label: 'L.ROOT', lat: 34.0, lng: -118.3 },
  { id: 'root-f', label: 'F.ROOT', lat: 52.4, lng: 4.9 }
];

const DNS_RESOLVER_NODES = [
  { id: 'resolver-bue', label: 'Resolver-BUE', lat: -34.6192, lng: -58.4244, region: 'sa' },
  { id: 'resolver-gru', label: 'Resolver-GRU', lat: -23.55, lng: -46.63, region: 'sa' },
  { id: 'resolver-mia', label: 'Resolver-MIA', lat: 25.76, lng: -80.19, region: 'na' },
  { id: 'resolver-mad', label: 'Resolver-MAD', lat: 40.41, lng: -3.7, region: 'eu' },
  { id: 'resolver-fra', label: 'Resolver-FRA', lat: 50.11, lng: 8.68, region: 'eu' }
];

const DNS_TLD_NODES = [
  { id: 'tld-com', tld: 'com', lat: 38.9, lng: -77.0, region: 'na' },
  { id: 'tld-net', tld: 'net', lat: 37.4, lng: -122.1, region: 'na' },
  { id: 'tld-org', tld: 'org', lat: 39.0, lng: -77.2, region: 'na' },
  { id: 'tld-ar', tld: 'ar', lat: -34.6, lng: -58.4, region: 'sa' },
  { id: 'tld-br', tld: 'br', lat: -23.5, lng: -46.6, region: 'sa' },
  { id: 'tld-eu', tld: 'eu', lat: 50.11, lng: 8.68, region: 'eu' },
  { id: 'tld-de', tld: 'de', lat: 52.52, lng: 13.4, region: 'eu' },
  { id: 'tld-uk', tld: 'uk', lat: 51.5, lng: -0.12, region: 'eu' },
  { id: 'tld-in', tld: 'in', lat: 19.07, lng: 72.87, region: 'asia' },
  { id: 'tld-cn', tld: 'cn', lat: 39.9, lng: 116.4, region: 'asia' },
  { id: 'tld-jp', tld: 'jp', lat: 35.67, lng: 139.65, region: 'asia' }
];

const DNS_AUTHORITATIVE_NODES = [
  { id: 'auth-virginia', label: 'AUTH-VA', lat: 38.95, lng: -77.45, region: 'na' },
  { id: 'auth-oregon', label: 'AUTH-OR', lat: 45.52, lng: -122.67, region: 'na' },
  { id: 'auth-frankfurt', label: 'AUTH-FRA', lat: 50.11, lng: 8.68, region: 'eu' },
  { id: 'auth-london', label: 'AUTH-LON', lat: 51.5, lng: -0.12, region: 'eu' },
  { id: 'auth-mumbai', label: 'AUTH-BOM', lat: 19.07, lng: 72.87, region: 'asia' },
  { id: 'auth-singapore', label: 'AUTH-SIN', lat: 1.29, lng: 103.85, region: 'asia' },
  { id: 'auth-tokyo', label: 'AUTH-TYO', lat: 35.67, lng: 139.65, region: 'asia' },
  { id: 'auth-sydney', label: 'AUTH-SYD', lat: -33.87, lng: 151.2, region: 'oceania' },
  { id: 'auth-saopaulo', label: 'AUTH-GRU', lat: -23.55, lng: -46.63, region: 'sa' },
  { id: 'auth-buenosaires', label: 'AUTH-BUE', lat: -34.6, lng: -58.38, region: 'sa' }
];

const REGION_TLD_POOL = {
  na: ['com', 'net', 'org'],
  sa: ['com', 'ar', 'br', 'org'],
  eu: ['eu', 'de', 'uk', 'com'],
  asia: ['cn', 'in', 'jp', 'com'],
  oceania: ['com', 'net']
};

const DOMAIN_PREFIXES = ['api', 'auth', 'mail', 'cdn', 'dns', 'core', 'edge', 'sync', 'cache', 'resolver'];
const DOMAIN_ORGS = ['atlas', 'vector', 'quantum', 'neural', 'helios', 'sentinel', 'orbit', 'delta'];

export const HOME_RESOLVER_COORDINATE = {
  lat: DNS_RESOLVER_NODES[0].lat,
  lng: DNS_RESOLVER_NODES[0].lng
};

export const DNS_ENGINE_DEFAULTS = {
  eventsPerTick: 3,
  dedupeWindowMs: 4200,
  maxActiveRoutes: 40
};

const randomFrom = (list) => list[Math.floor(Math.random() * list.length)];

const normalizeLongitude = (value) => {
  let normalized = value;
  while (normalized > 180) normalized -= 360;
  while (normalized < -180) normalized += 360;
  return normalized;
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const toRadians = (degrees) => (degrees * Math.PI) / 180;
const computeAngularDistance = ({ startLat, startLng, endLat, endLng }) => {
  const startLatRad = toRadians(startLat);
  const endLatRad = toRadians(endLat);
  const deltaLatRad = toRadians(endLat - startLat);
  const deltaLngRad = toRadians(normalizeLongitude(endLng - startLng));

  const haversineA =
    Math.sin(deltaLatRad / 2) ** 2 +
    Math.cos(startLatRad) * Math.cos(endLatRad) * Math.sin(deltaLngRad / 2) ** 2;
  return 2 * Math.atan2(Math.sqrt(haversineA), Math.sqrt(1 - haversineA));
};

const calculateArcAltitude = ({ startLat, startLng, endLat, endLng }) => {
  // Usamos distancia angular real sobre esfera para que rutas cortas no levanten arcos innecesarios.
  const angularDistance = computeAngularDistance({ startLat, startLng, endLat, endLng });
  const normalizedDistance = clamp(angularDistance / Math.PI, 0, 1);

  // Curva por tramos: mantenemos un piso seguro para evitar intersección visual con el globo.
  const curvedDistance = normalizedDistance ** 1.42;
  const closeRouteThreshold = 0.085;
  if (normalizedDistance <= closeRouteThreshold) {
    return 0.068 + normalizedDistance * 0.11;
  }

  const baseAltitude = 0.078;
  const maxExtraAltitude = 0.205;
  return baseAltitude + curvedDistance * maxExtraAltitude;
};

const calculateResponseDelayMs = ({ resolver, authoritative, queryType }) => {
  const angularDistance = computeAngularDistance({
    startLat: resolver.lat,
    startLng: resolver.lng,
    endLat: authoritative.lat,
    endLng: authoritative.lng
  });
  const normalizedDistance = clamp(angularDistance / Math.PI, 0, 1);

  const baseLatencyMs = 260;
  const distanceLatencyMs = normalizedDistance * 950;
  const queryCostMs =
    queryType === 'MX' ? 180 : queryType === 'TXT' ? 130 : queryType === 'NS' ? 90 : 60;
  return Math.round(baseLatencyMs + distanceLatencyMs + queryCostMs);
};

const resolveTldNodeByRegion = (region) => {
  const candidates = DNS_TLD_NODES.filter((tldNode) =>
    (REGION_TLD_POOL[region] || []).includes(tldNode.tld)
  );
  return candidates.length > 0 ? randomFrom(candidates) : randomFrom(DNS_TLD_NODES);
};

const resolveAuthoritativeNodeByTld = (tldNode) => {
  const candidates = DNS_AUTHORITATIVE_NODES.filter((node) => node.region === tldNode.region);
  return candidates.length > 0 ? randomFrom(candidates) : randomFrom(DNS_AUTHORITATIVE_NODES);
};

const buildDnsDomain = (tldNode, sequence) => {
  const prefix = randomFrom(DOMAIN_PREFIXES);
  const organization = randomFrom(DOMAIN_ORGS);
  const serial = String(sequence).padStart(4, '0');
  return `${prefix}${serial}.${organization}.${tldNode.tld}`;
};

const createCanonicalRouteId = ({ sourceId, targetId, queryType, routePhase, bucketStart }) =>
  `${sourceId}|${targetId}|${queryType}|${routePhase}|${bucketStart}`;

const createDnsEvent = ({ sequence, now }) => {
  const resolver = randomFrom(DNS_RESOLVER_NODES);
  const root = randomFrom(DNS_ROOT_NODES);
  const tldRegion = Math.random() < 0.78 ? resolver.region : randomFrom(['na', 'eu', 'asia']);
  const tldNode = resolveTldNodeByRegion(tldRegion);
  const authoritative = resolveAuthoritativeNodeByTld(tldNode);
  const queryType = randomFrom(DNS_QUERY_TYPES);
  const ttlMs = DNS_TTL_BY_TYPE_MS[queryType] || 8000;
  const domain = buildDnsDomain(tldNode, sequence);

  return {
    eventId: `dns-event-${sequence}`,
    createdAt: now,
    queryType,
    ttlMs,
    domain,
    nodes: {
      resolver,
      root,
      tld: tldNode,
      authoritative
    }
  };
};

const createDnsRequestRoute = ({ event, dedupeWindowMs }) => {
  const bucketStart = Math.floor(event.createdAt / dedupeWindowMs) * dedupeWindowMs;
  const resolver = event.nodes.resolver;
  const authoritative = event.nodes.authoritative;
  const routeId = createCanonicalRouteId({
    sourceId: resolver.id,
    targetId: authoritative.id,
    queryType: event.queryType,
    routePhase: 'request',
    bucketStart
  });

  return {
    routeId,
    arcId: routeId,
    eventId: event.eventId,
    createdAt: event.createdAt,
    expiresAt: event.createdAt + event.ttlMs,
    startLat: resolver.lat,
    startLng: resolver.lng,
    endLat: authoritative.lat,
    endLng: authoritative.lng,
    altitude: calculateArcAltitude({
      startLat: resolver.lat,
      startLng: resolver.lng,
      endLat: authoritative.lat,
      endLng: authoritative.lng
    }),
    dashStart: 0,
    dashLength: 0.24,
    stroke: 0.12,
    color: '#FFD000',
    dns: {
      routePhase: 'request',
      queryType: event.queryType,
      domain: event.domain,
      ttlMs: event.ttlMs,
      hops: [
        event.nodes.resolver.label,
        event.nodes.root.label,
        `TLD-${event.nodes.tld.tld.toUpperCase()}`,
        event.nodes.authoritative.label
      ]
    }
  };
};

const createDnsResponseRoute = ({ event, dedupeWindowMs }) => {
  const bucketStart = Math.floor(event.createdAt / dedupeWindowMs) * dedupeWindowMs;
  const resolver = event.nodes.resolver;
  const authoritative = event.nodes.authoritative;
  const routeId = createCanonicalRouteId({
    sourceId: authoritative.id,
    targetId: resolver.id,
    queryType: event.queryType,
    routePhase: 'response',
    bucketStart
  });

  const responseDelayMs = calculateResponseDelayMs({
    resolver,
    authoritative,
    queryType: event.queryType
  });
  const responseCreatedAt = event.createdAt + responseDelayMs;

  return {
    routeId,
    arcId: routeId,
    eventId: event.eventId,
    createdAt: responseCreatedAt,
    expiresAt: responseCreatedAt + event.ttlMs,
    startLat: authoritative.lat,
    startLng: authoritative.lng,
    endLat: resolver.lat,
    endLng: resolver.lng,
    altitude: calculateArcAltitude({
      startLat: authoritative.lat,
      startLng: authoritative.lng,
      endLat: resolver.lat,
      endLng: resolver.lng
    }),
    // Delay pequeño para que se perciba primero request y luego response.
    dashStart: 0.28,
    dashLength: 0.2,
    stroke: 0.1,
    color: '#38f6ff',
    dns: {
      routePhase: 'response',
      queryType: event.queryType,
      domain: event.domain,
      ttlMs: event.ttlMs,
      responseDelayMs,
      hops: [
        event.nodes.authoritative.label,
        `TLD-${event.nodes.tld.tld.toUpperCase()}`,
        event.nodes.root.label,
        event.nodes.resolver.label
      ]
    }
  };
};

const buildDestinationPoints = (dnsEvents) =>
  dnsEvents.map((event) => ({
    lat: event.nodes.authoritative.lat,
    lng: event.nodes.authoritative.lng,
    weight: event.queryType === 'MX' ? 28 : event.queryType === 'TXT' ? 18 : 22
  }));

export const buildDnsTick = ({ now, previousRoutes, sequence, config = DNS_ENGINE_DEFAULTS }) => {
  const eventsPerTick = config.eventsPerTick || DNS_ENGINE_DEFAULTS.eventsPerTick;
  const dedupeWindowMs = config.dedupeWindowMs || DNS_ENGINE_DEFAULTS.dedupeWindowMs;
  const maxActiveRoutes = config.maxActiveRoutes || DNS_ENGINE_DEFAULTS.maxActiveRoutes;

  const dnsEvents = [];
  let nextSequence = sequence;
  for (let index = 0; index < eventsPerTick; index += 1) {
    nextSequence += 1;
    dnsEvents.push(createDnsEvent({ sequence: nextSequence, now }));
  }

  const incomingRoutes = dnsEvents.flatMap((event) => [
    createDnsRequestRoute({ event, dedupeWindowMs }),
    createDnsResponseRoute({ event, dedupeWindowMs })
  ]);
  const alivePreviousRoutes = previousRoutes.filter((route) => route.expiresAt > now);
  const expiredRoutesCount = previousRoutes.length - alivePreviousRoutes.length;

  const routeMap = new Map(alivePreviousRoutes.map((route) => [route.routeId, route]));
  let dedupedRoutesCount = 0;
  incomingRoutes.forEach((route) => {
    const existingRoute = routeMap.get(route.routeId);
    if (existingRoute) {
      dedupedRoutesCount += 1;
    }
    if (!existingRoute || route.createdAt >= existingRoute.createdAt) {
      routeMap.set(route.routeId, route);
    }
  });

  const activeRoutes = Array.from(routeMap.values())
    .sort((left, right) => left.createdAt - right.createdAt)
    .slice(-maxActiveRoutes);
  const renderRoutes = activeRoutes.filter((route) => route.createdAt <= now);

  return {
    nextSequence,
    dnsEvents,
    destinationPoints: buildDestinationPoints(dnsEvents),
    activeRoutes,
    renderRoutes,
    metrics: {
      generatedEvents: dnsEvents.length,
      incomingRoutes: incomingRoutes.length,
      uniqueRoutes: activeRoutes.length,
      dedupedRoutes: dedupedRoutesCount,
      expiredRoutes: expiredRoutesCount
    }
  };
};
