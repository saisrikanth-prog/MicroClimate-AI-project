/**
 * MicroClimate AI — Crop Recommendation Engine
 * Calibrated against ICAR (Indian Council of Agricultural Research) and
 * FAO EcoCrop environmental envelopes for Indian agro-climatic conditions.
 */

export type CropCategory =
  | 'Cereals & Millets'
  | 'Pulses'
  | 'Oilseeds'
  | 'Cash & Commercial'
  | 'Spices & Plantation'
  | 'Vegetables & Melons';

export type AgriculturalSeason = 'kharif' | 'rabi' | 'zaid' | 'annual';
export type ClimateScenario = 'ssp245' | 'ssp585';

export interface CropDefinition {
  id: string;
  name: string;
  hindiName?: string;
  category: CropCategory;
  seasons: AgriculturalSeason[];
  sowingMonths: number[]; // 1-12 (1 = Jan, 12 = Dec)
  harvestDurationDays: number;
  // Temperature thresholds (°C)
  tOptMin: number;
  tOptMax: number;
  tAbsMin: number;
  tAbsMax: number;
  // Water / Rainfall thresholds (mm per growing cycle)
  rOptMin: number;
  rOptMax: number;
  rAbsMin: number;
  rAbsMax: number;
  waterNeed: 'Low' | 'Moderate' | 'High';
  // Agronomic guidance
  sowingWindow: string;
  irrigationGuidance: string;
  weatherRisks: string;
  practicalAdvice: string;
}

export interface ClimateContextForAdvisory {
  locationName: string;
  adminLevel: 'India' | 'State' | 'District' | 'Block' | 'Panchayat';
  stateName: string;
  districtName?: string;
  blockName?: string;
  panchayatName?: string;
  annualRainfallMm: number;
  swMonsoonMm: number;
  neMonsoonMm: number;
  dryRainMm: number;
  meanTempC: number;
  maxTempC: number;
  minTempC: number;
  meanHumidityPct: number;
  monthlyRain?: Array<number | null>;
  monthlyTmean?: Array<number | null>;
  heavyRainDays?: number;
  maxDailyRainMm?: number;
  forecast?: {
    forecastRainSumMm: number;
    forecastMeanTempC: number;
    forecastDays: number;
  };
  // Future projection properties
  dataMode?: 'historical' | 'current' | 'forecast' | 'projection';
  scenario?: ClimateScenario;
  projectedYear?: number;
  rainUncertaintyRangeMm?: [number, number];
  tempUncertaintyRangeC?: [number, number];
  modelsUsed?: string[];
}

export type SuitabilityTier = 'Highly Suitable' | 'Suitable' | 'Less Suitable';

export interface CropRecommendationResult {
  crop: CropDefinition;
  score: number; // 0 - 100
  tier: SuitabilityTier;
  reasons: string[];
  rainfallFit: {
    expectedMm: number;
    requiredRange: [number, number];
    status: 'Optimal' | 'Adequate (Supplemental Irrigation)' | 'Deficit' | 'Excessive';
    explanation: string;
  };
  temperatureFit: {
    observedC: number;
    optimalRange: [number, number];
    status: 'Optimal' | 'Tolerable' | 'Heat Stress' | 'Cold Stress';
    explanation: string;
  };
  waterFit: {
    category: 'Low' | 'Moderate' | 'High';
    explanation: string;
  };
  sowingWindow: string;
  weatherRisks: string;
  practicalAdvice: string;
  // Future climate projection details
  isProjection?: boolean;
  projectedYear?: number;
  scenario?: ClimateScenario;
  projectedRainfallMm?: number;
  projectedMeanTempC?: number;
  projectedMaxTempC?: number;
  projectedRainUncertaintyRangeMm?: [number, number];
  projectedTempUncertaintyRangeC?: [number, number];
  modelsUsed?: string[];
  climateRisks?: string;
  scenarioExplanation?: string;
}

/**
 * Verified Indian Crop Database (ICAR / FAO EcoCrop calibrated)
 */
export const INDIAN_CROPS_DATABASE: CropDefinition[] = [
  // 1. Rice / Paddy
  {
    id: 'rice_kharif',
    name: 'Paddy / Rice (धान)',
    hindiName: 'धान',
    category: 'Cereals & Millets',
    seasons: ['kharif'],
    sowingMonths: [6, 7],
    harvestDurationDays: 120,
    tOptMin: 22,
    tOptMax: 32,
    tAbsMin: 18,
    tAbsMax: 38,
    rOptMin: 1000,
    rOptMax: 2200,
    rAbsMin: 650,
    rAbsMax: 3500,
    waterNeed: 'High',
    sowingWindow: 'June 15 – July 20 (Monsoon onset)',
    irrigationGuidance: 'Standing water of 3–5 cm during tillering to panicle initiation; drain field 10 days before harvest.',
    weatherRisks: 'Dry spells >12 days during flowering cause spikelet sterility; heavy rainfall at harvest causes lodging.',
    practicalAdvice: 'Opt for SRI (System of Rice Intensification) or direct seeded rice (DSR) to conserve 25–30% water.',
  },
  // 2. Wheat
  {
    id: 'wheat_rabi',
    name: 'Wheat (गेहूं)',
    hindiName: 'गेहूं',
    category: 'Cereals & Millets',
    seasons: ['rabi'],
    sowingMonths: [10, 11],
    harvestDurationDays: 130,
    tOptMin: 15,
    tOptMax: 24,
    tAbsMin: 8,
    tAbsMax: 32,
    rOptMin: 350,
    rOptMax: 600,
    rAbsMin: 200,
    rAbsMax: 900,
    waterNeed: 'Moderate',
    sowingWindow: 'October 25 – November 20 (Optimal timely window)',
    irrigationGuidance: 'Requires 4–6 irrigations. Crucial irrigation at Crown Root Initiation (CRI) 20–25 days after sowing.',
    weatherRisks: 'Terminal heat stress (>30°C in February–March) shrivels grains; excessive winter rains invite yellow rust.',
    practicalAdvice: 'Adopt heat-tolerant certified varieties (e.g., HD-3226, DBW-187, PBW-826) if sowing is delayed past Nov 25.',
  },
  // 3. Maize
  {
    id: 'maize_kharif',
    name: 'Maize / Corn (मक्का)',
    hindiName: 'मक्का',
    category: 'Cereals & Millets',
    seasons: ['kharif', 'rabi', 'zaid'],
    sowingMonths: [6, 7, 10, 11, 2, 3],
    harvestDurationDays: 95,
    tOptMin: 18,
    tOptMax: 30,
    tAbsMin: 12,
    tAbsMax: 36,
    rOptMin: 500,
    rOptMax: 850,
    rAbsMin: 350,
    rAbsMax: 1400,
    waterNeed: 'Moderate',
    sowingWindow: 'Kharif: June 15 – July 15 · Rabi: October 15 – November 15',
    irrigationGuidance: 'Ensure well-drained soil. Tasseling and silking are critical moisture-sensitive stages.',
    weatherRisks: 'Extremely sensitive to waterlogging during seedling emergence (causes yellowing and root rot).',
    practicalAdvice: 'Sow on ridges or broad beds to prevent water stagnation; scout early for Fall Armyworm (FAW).',
  },
  // 4. Pearl Millet / Bajra
  {
    id: 'bajra_kharif',
    name: 'Pearl Millet / Bajra (बाजरा)',
    hindiName: 'बाजरा',
    category: 'Cereals & Millets',
    seasons: ['kharif', 'zaid'],
    sowingMonths: [6, 7],
    harvestDurationDays: 85,
    tOptMin: 24,
    tOptMax: 35,
    tAbsMin: 15,
    tAbsMax: 42,
    rOptMin: 350,
    rOptMax: 650,
    rAbsMin: 200,
    rAbsMax: 1100,
    waterNeed: 'Low',
    sowingWindow: 'June 20 – July 15 (After first soaking rains)',
    irrigationGuidance: 'Primarily rainfed; requires 1 supplemental irrigation during flowering if a prolonged dry spell occurs.',
    weatherRisks: 'Heavy rainfall during flowering washes away pollen and favors ergot disease.',
    practicalAdvice: 'Ideal climate-resilient crop for dryland and light soils. Minimal chemical fertilizer needed.',
  },
  // 5. Sorghum / Jowar
  {
    id: 'jowar_kharif',
    name: 'Sorghum / Jowar (ज्वार)',
    hindiName: 'ज्वार',
    category: 'Cereals & Millets',
    seasons: ['kharif', 'rabi'],
    sowingMonths: [6, 7, 9, 10],
    harvestDurationDays: 105,
    tOptMin: 22,
    tOptMax: 33,
    tAbsMin: 14,
    tAbsMax: 40,
    rOptMin: 450,
    rOptMax: 750,
    rAbsMin: 300,
    rAbsMax: 1200,
    waterNeed: 'Low',
    sowingWindow: 'Kharif: June 20 – July 10 · Rabi: September 15 – October 15',
    irrigationGuidance: 'Rainfed; deep root system extracts subsoil moisture efficiently.',
    weatherRisks: 'Continuous cloudiness and humidity promote shoot fly and grain mold.',
    practicalAdvice: 'Treat seed with Imidacloprid 70 WS (5 g/kg seed) to prevent shoot fly damage during seedling stage.',
  },
  // 6. Finger Millet / Ragi
  {
    id: 'ragi_kharif',
    name: 'Finger Millet / Ragi (रागी)',
    hindiName: 'रागी',
    category: 'Cereals & Millets',
    seasons: ['kharif'],
    sowingMonths: [6, 7, 8],
    harvestDurationDays: 110,
    tOptMin: 20,
    tOptMax: 30,
    tAbsMin: 12,
    tAbsMax: 35,
    rOptMin: 600,
    rOptMax: 1000,
    rAbsMin: 400,
    rAbsMax: 1600,
    waterNeed: 'Low',
    sowingWindow: 'July 01 – July 31',
    irrigationGuidance: 'Grown largely rainfed; highly drought-hardy once established.',
    weatherRisks: 'Blast disease under prolonged cool, foggy, high-humidity mornings.',
    practicalAdvice: 'Rich in dietary calcium and iron. Suitable for hilly, red, and laterite soil tracts.',
  },
  // 7. Chickpea / Gram
  {
    id: 'chickpea_rabi',
    name: 'Chickpea / Bengal Gram (चना)',
    hindiName: 'चना',
    category: 'Pulses',
    seasons: ['rabi'],
    sowingMonths: [10, 11],
    harvestDurationDays: 115,
    tOptMin: 15,
    tOptMax: 25,
    tAbsMin: 8,
    tAbsMax: 32,
    rOptMin: 250,
    rOptMax: 450,
    rAbsMin: 150,
    rAbsMax: 700,
    waterNeed: 'Low',
    sowingWindow: 'October 15 – November 10',
    irrigationGuidance: 'Requires 1–2 light irrigations (pre-flowering and pod development). Never flood.',
    weatherRisks: 'Excessive rain or overcast weather during flowering triggers flower drop and Ascochyta blight.',
    practicalAdvice: 'Treat seed with Trichoderma viride (4 g/kg) and Rhizobium inoculant; set pheromone traps for pod borer.',
  },
  // 8. Pigeonpea / Arhar / Tur
  {
    id: 'pigeonpea_kharif',
    name: 'Pigeonpea / Tur / Arhar (अरहर)',
    hindiName: 'अरहर',
    category: 'Pulses',
    seasons: ['kharif', 'annual'],
    sowingMonths: [6, 7],
    harvestDurationDays: 160,
    tOptMin: 20,
    tOptMax: 32,
    tAbsMin: 14,
    tAbsMax: 38,
    rOptMin: 600,
    rOptMax: 1000,
    rAbsMin: 400,
    rAbsMax: 1500,
    waterNeed: 'Low',
    sowingWindow: 'June 15 – July 15',
    irrigationGuidance: 'Deep taproot system withstands mid-season dry spells; provide drainage in heavy soils.',
    weatherRisks: 'Water stagnation for >48 hours leads to Phytophthora stem blight and root asphyxiation.',
    practicalAdvice: 'Intercrop with soybean or groundnut in 1:2 ratio to maximize income and buffer rainfall variability.',
  },
  // 9. Green Gram / Moong
  {
    id: 'greengram_kharif_zaid',
    name: 'Green Gram / Moong (मूंग)',
    hindiName: 'मूंग',
    category: 'Pulses',
    seasons: ['kharif', 'zaid'],
    sowingMonths: [6, 7, 3, 4],
    harvestDurationDays: 65,
    tOptMin: 24,
    tOptMax: 35,
    tAbsMin: 15,
    tAbsMax: 40,
    rOptMin: 350,
    rOptMax: 600,
    rAbsMin: 200,
    rAbsMax: 900,
    waterNeed: 'Low',
    sowingWindow: 'Kharif: June 20 – July 10 · Zaid/Summer: March 15 – April 10',
    irrigationGuidance: 'In Zaid summer: 3–4 light irrigations at 10–12 day intervals; stop 10 days before maturity.',
    weatherRisks: 'Late rains at harvest cause grain discoloration and pre-harvest sprouting in the pod.',
    practicalAdvice: 'Short 60-day catch crop; fixes atmospheric nitrogen to enrich soil for succeeding crops.',
  },
  // 10. Black Gram / Urad
  {
    id: 'blackgram_kharif',
    name: 'Black Gram / Urad (उड़द)',
    hindiName: 'उड़द',
    category: 'Pulses',
    seasons: ['kharif', 'zaid'],
    sowingMonths: [6, 7, 2, 3],
    harvestDurationDays: 75,
    tOptMin: 24,
    tOptMax: 34,
    tAbsMin: 16,
    tAbsMax: 38,
    rOptMin: 400,
    rOptMax: 700,
    rAbsMin: 250,
    rAbsMax: 1000,
    waterNeed: 'Low',
    sowingWindow: 'June 25 – July 15',
    irrigationGuidance: 'Requires adequate drainage; sensitive to waterlogging at vegetative stage.',
    weatherRisks: 'Yellow Mosaic Virus (spread by whiteflies) during humid warm conditions.',
    practicalAdvice: 'Select YMV-resistant cultivars (e.g., Pant U-31, PU-19); spray yellow sticky traps for whiteflies.',
  },
  // 11. Mustard & Rapeseed
  {
    id: 'mustard_rabi',
    name: 'Mustard / Rapeseed (सरसों)',
    hindiName: 'सरसों',
    category: 'Oilseeds',
    seasons: ['rabi'],
    sowingMonths: [9, 10],
    harvestDurationDays: 120,
    tOptMin: 12,
    tOptMax: 25,
    tAbsMin: 6,
    tAbsMax: 32,
    rOptMin: 250,
    rOptMax: 450,
    rAbsMin: 150,
    rAbsMax: 700,
    waterNeed: 'Low',
    sowingWindow: 'October 01 – October 25 (Early sowing avoids peak aphid season)',
    irrigationGuidance: 'Requires 2 irrigations: first at flowering (30–35 DAS) and second at pod formation (60–65 DAS).',
    weatherRisks: 'Mustard aphid (Lipaphis erysimi) flare-up during overcast, warm days in Dec–Jan.',
    practicalAdvice: 'Sowing in early October is the single most effective cultural defense against aphid losses.',
  },
  // 12. Soybean
  {
    id: 'soybean_kharif',
    name: 'Soybean (सोयाबीन)',
    hindiName: 'सोयाबीन',
    category: 'Oilseeds',
    seasons: ['kharif'],
    sowingMonths: [6, 7],
    harvestDurationDays: 100,
    tOptMin: 22,
    tOptMax: 32,
    tAbsMin: 15,
    tAbsMax: 38,
    rOptMin: 650,
    rOptMax: 950,
    rAbsMin: 450,
    rAbsMax: 1400,
    waterNeed: 'Moderate',
    sowingWindow: 'June 20 – July 10 (When 75–100 mm monsoon rain is received)',
    irrigationGuidance: 'Pod-filling stage is critically moisture-sensitive; provide supplemental irrigation if dry spell occurs.',
    weatherRisks: 'Prolonged dry spell during flowering causes pod drop; water stagnation reduces nodulation.',
    practicalAdvice: 'Adopt Broad-Bed Furrow (BBF) or Ridge & Furrow sowing to manage both heavy rain drainage and moisture retention.',
  },
  // 13. Groundnut / Peanut
  {
    id: 'groundnut_kharif',
    name: 'Groundnut / Peanut (मूंगफली)',
    hindiName: 'मूंगफली',
    category: 'Oilseeds',
    seasons: ['kharif', 'zaid'],
    sowingMonths: [6, 7, 1, 2],
    harvestDurationDays: 110,
    tOptMin: 22,
    tOptMax: 32,
    tAbsMin: 14,
    tAbsMax: 38,
    rOptMin: 500,
    rOptMax: 800,
    rAbsMin: 350,
    rAbsMax: 1200,
    waterNeed: 'Moderate',
    sowingWindow: 'Kharif: June 15 – July 15 · Summer: January 15 – February 15',
    irrigationGuidance: 'Crucial irrigation at pegging and pod development; avoid irrigation during harvest to prevent mold.',
    weatherRisks: 'Heavy clay soil compaction prevents peg penetration; unseasonal rain at harvest triggers aflatoxin.',
    practicalAdvice: 'Apply Gypsum @ 200–250 kg/ha at pegging (40–45 DAS) to supply calcium and sulfur for robust pod filling.',
  },
  // 14. Cotton
  {
    id: 'cotton_kharif',
    name: 'Cotton (कपास)',
    hindiName: 'कपास',
    category: 'Cash & Commercial',
    seasons: ['kharif'],
    sowingMonths: [5, 6, 7],
    harvestDurationDays: 160,
    tOptMin: 24,
    tOptMax: 35,
    tAbsMin: 18,
    tAbsMax: 42,
    rOptMin: 650,
    rOptMax: 1100,
    rAbsMin: 450,
    rAbsMax: 1600,
    waterNeed: 'Moderate',
    sowingWindow: 'North India: May · Central/South India: June 15 – July 15',
    irrigationGuidance: 'Alternate furrow irrigation reduces water use by 30%; cease irrigation 2 weeks before first boll opening.',
    weatherRisks: 'Pink bollworm and whitefly pressure; rain during boll burst discolors lint and degrades quality.',
    practicalAdvice: 'Install pheromone traps (5/ha) for pink bollworm monitoring; avoid excess nitrogen which induces rank vegetative growth.',
  },
  // 15. Sugarcane
  {
    id: 'sugarcane_annual',
    name: 'Sugarcane (गन्ना)',
    hindiName: 'गन्ना',
    category: 'Cash & Commercial',
    seasons: ['annual', 'kharif', 'rabi'],
    sowingMonths: [10, 11, 2, 3],
    harvestDurationDays: 330,
    tOptMin: 22,
    tOptMax: 35,
    tAbsMin: 12,
    tAbsMax: 42,
    rOptMin: 1400,
    rOptMax: 2500,
    rAbsMin: 800,
    rAbsMax: 3500,
    waterNeed: 'High',
    sowingWindow: 'Autumn: October – November · Spring: February – March',
    irrigationGuidance: 'High water demand. Requires 12–20 irrigations in semi-arid zones; trash mulching saves 3–4 irrigations.',
    weatherRisks: 'Frost dips <6°C in North India damage terminal buds; severe water deficit stunts tillering.',
    practicalAdvice: 'Adopt drip fertigation and ring-pit planting system to increase cane yield and save 40% water.',
  },
  // 16. Potato
  {
    id: 'potato_rabi',
    name: 'Potato (आलू)',
    hindiName: 'आलू',
    category: 'Vegetables & Melons',
    seasons: ['rabi'],
    sowingMonths: [10, 11],
    harvestDurationDays: 90,
    tOptMin: 15,
    tOptMax: 22,
    tAbsMin: 6,
    tAbsMax: 28,
    rOptMin: 350,
    rOptMax: 550,
    rAbsMin: 200,
    rAbsMax: 800,
    waterNeed: 'Moderate',
    sowingWindow: 'October 15 – November 05',
    irrigationGuidance: 'Light, frequent irrigations (every 7–10 days). Tuber initiation requires cool night temp ~15–18°C.',
    weatherRisks: 'Late Blight (Phytophthora infestans) epidemics when RH >85% and temperatures range 12–18°C.',
    practicalAdvice: 'Use certified disease-free tubers; apply prophylactic spray of Mancozeb (0.2%) before canopy closure.',
  },
  // 17. Tomato
  {
    id: 'tomato_all',
    name: 'Tomato (टमाटर)',
    hindiName: 'टमाटर',
    category: 'Vegetables & Melons',
    seasons: ['rabi', 'kharif', 'zaid'],
    sowingMonths: [6, 7, 10, 11, 1, 2],
    harvestDurationDays: 100,
    tOptMin: 18,
    tOptMax: 28,
    tAbsMin: 10,
    tAbsMax: 35,
    rOptMin: 400,
    rOptMax: 700,
    rAbsMin: 250,
    rAbsMax: 1100,
    waterNeed: 'Moderate',
    sowingWindow: 'Kharif: June–July · Rabi: October–November · Summer: January–February',
    irrigationGuidance: 'Drip irrigation with silver-black plastic mulch optimizes soil moisture and prevents fruit contact with soil.',
    weatherRisks: 'Fruit cracking occurs with sudden irrigation after dry spells; blossom-end rot under calcium/moisture deficit.',
    practicalAdvice: 'Stake indeterminate varieties with bamboo poles; ensure regular, consistent watering to prevent fruit splitting.',
  },
  // 18. Chilli / Red Pepper
  {
    id: 'chilli_all',
    name: 'Chilli (मिर्च)',
    hindiName: 'मिर्च',
    category: 'Spices & Plantation',
    seasons: ['kharif', 'rabi'],
    sowingMonths: [6, 7, 10, 11],
    harvestDurationDays: 140,
    tOptMin: 20,
    tOptMax: 30,
    tAbsMin: 12,
    tAbsMax: 36,
    rOptMin: 600,
    rOptMax: 1000,
    rAbsMin: 400,
    rAbsMax: 1500,
    waterNeed: 'Moderate',
    sowingWindow: 'Kharif: June 15 – July 15 · Rabi: October',
    irrigationGuidance: 'Sensitive to both drought and waterlogging. Furrow or drip irrigation recommended.',
    weatherRisks: 'Thrips and mites transmit leaf curl virus during dry, warm spells; fruit rot / anthracnose in heavy rain.',
    practicalAdvice: 'Intercrop with 2 border rows of maize or bajra as barrier against viral vector thrips.',
  },
  // 19. Turmeric
  {
    id: 'turmeric_kharif',
    name: 'Turmeric (हल्दी)',
    hindiName: 'हल्दी',
    category: 'Spices & Plantation',
    seasons: ['kharif', 'annual'],
    sowingMonths: [5, 6],
    harvestDurationDays: 240,
    tOptMin: 20,
    tOptMax: 32,
    tAbsMin: 14,
    tAbsMax: 38,
    rOptMin: 1200,
    rOptMax: 2000,
    rAbsMin: 700,
    rAbsMax: 3000,
    waterNeed: 'High',
    sowingWindow: 'May 01 – June 15 (With pre-monsoon showers)',
    irrigationGuidance: 'Apply organic mulch (green leaves @ 12–15 t/ha) at planting to preserve moisture and suppress weeds.',
    weatherRisks: 'Rhizome rot under poor drainage and heavy waterlogging.',
    practicalAdvice: 'Plant on raised beds (15–20 cm high, 1.2 m wide); treat seed rhizomes with Trichoderma.',
  },
  // 20. Black Pepper
  {
    id: 'black_pepper',
    name: 'Black Pepper (काली मिर्च)',
    hindiName: 'काली मिर्च',
    category: 'Spices & Plantation',
    seasons: ['annual'],
    sowingMonths: [5, 6],
    harvestDurationDays: 365,
    tOptMin: 20,
    tOptMax: 32,
    tAbsMin: 12,
    tAbsMax: 38,
    rOptMin: 1800,
    rOptMax: 3500,
    rAbsMin: 1200,
    rAbsMax: 4500,
    waterNeed: 'High',
    sowingWindow: 'May – June (Onset of South-West monsoon)',
    irrigationGuidance: 'Perennial spice requiring humid tropical climate with well-distributed rain; misting during dry summer.',
    weatherRisks: 'Quick wilt (Phytophthora foot rot) during heavy torrential monsoon if drainage is blocked.',
    practicalAdvice: 'Train vines on shade trees (Silver Oak / Erythrina); drench root basins with bio-fungicide Trichoderma.',
  },
  // 21. Cardamom
  {
    id: 'cardamom',
    name: 'Small Cardamom (इलायची)',
    hindiName: 'छोटी इलायची',
    category: 'Spices & Plantation',
    seasons: ['annual'],
    sowingMonths: [6, 7],
    harvestDurationDays: 365,
    tOptMin: 15,
    tOptMax: 26,
    tAbsMin: 10,
    tAbsMax: 32,
    rOptMin: 1500,
    rOptMax: 3500,
    rAbsMin: 1200,
    rAbsMax: 4500,
    waterNeed: 'High',
    sowingWindow: 'June – July (Western Ghats & NE Highlands)',
    irrigationGuidance: 'High elevation crop (600–1500 m MSL) requiring continuous moist microclimate and overhead shade canopy.',
    weatherRisks: 'High temperatures >32°C cause severe capsule dropping; rhizome rot in poorly drained gullies.',
    practicalAdvice: 'Regulate shade to 50%; provide overhead sprinkler misting during February–May dry spell.',
  },
  // 22. Watermelon & Summer Melons
  {
    id: 'watermelon_zaid',
    name: 'Watermelon / Summer Melons (तरबूज)',
    hindiName: 'तरबूज',
    category: 'Vegetables & Melons',
    seasons: ['zaid'],
    sowingMonths: [1, 2, 3],
    harvestDurationDays: 85,
    tOptMin: 24,
    tOptMax: 36,
    tAbsMin: 18,
    tAbsMax: 42,
    rOptMin: 300,
    rOptMax: 500,
    rAbsMin: 150,
    rAbsMax: 800,
    waterNeed: 'Low',
    sowingWindow: 'January 15 – March 15',
    irrigationGuidance: 'Riverbed or drip fertigation. Frequent light watering until fruit setting; withhold water 5 days before harvest.',
    weatherRisks: 'Sudden rain or high humidity at ripening reduces sugar Brix and invites powdery mildew/fruit fly.',
    practicalAdvice: 'Grow on silver-black reflective mulch; high sunlight and warm dry weather enhance sweetness.',
  },
];

/**
 * Calculate Trapezoidal Membership / Suitability Score
 */
function calculateTrapezoidScore(
  val: number,
  optMin: number,
  optMax: number,
  absMin: number,
  absMax: number
): number {
  if (val >= optMin && val <= optMax) {
    return 100;
  }
  if (val < absMin || val > absMax) {
    // Outside absolute tolerance
    const distance = val < absMin ? absMin - val : val - absMax;
    return Math.max(15, Math.round(40 - distance * 2));
  }
  if (val < optMin) {
    // Ramp up from absMin to optMin (50 -> 100)
    const ratio = (val - absMin) / (optMin - absMin);
    return Math.round(50 + ratio * 50);
  }
  // Ramp down from optMax to absMax (100 -> 50)
  const ratio = (absMax - val) / (absMax - optMax);
  return Math.round(50 + ratio * 50);
}

/**
 * Evaluate Crop Suitability for a given location and growing season/month
 */
export function evaluateCropSuitability(
  crop: CropDefinition,
  climate: ClimateContextForAdvisory,
  selectedPeriod: {
    type: 'season' | 'month';
    value: AgriculturalSeason | number; // 'kharif' | 'rabi' | 'zaid' | 'annual' OR 1-12
  }
): CropRecommendationResult {
  // 1. Determine relevant rainfall and temperature for this growing period
  let periodRainfall = climate.annualRainfallMm;
  let periodTempMean = climate.meanTempC;

  if (selectedPeriod.type === 'season') {
    const s = selectedPeriod.value as AgriculturalSeason;
    if (s === 'kharif') {
      periodRainfall = climate.swMonsoonMm > 0 ? climate.swMonsoonMm : climate.annualRainfallMm * 0.72;
    } else if (s === 'rabi') {
      periodRainfall = (climate.neMonsoonMm > 0 ? climate.neMonsoonMm : climate.annualRainfallMm * 0.18) + (climate.dryRainMm * 0.4);
    } else if (s === 'zaid') {
      periodRainfall = climate.dryRainMm > 0 ? climate.dryRainMm : climate.annualRainfallMm * 0.10;
    } else {
      periodRainfall = climate.annualRainfallMm;
    }
  } else {
    // Specific month (1-12)
    const mIdx = (selectedPeriod.value as number) - 1;
    if (climate.monthlyRain && climate.monthlyRain[mIdx] != null) {
      // Scale monthly rain over typical 3-4 month crop duration
      periodRainfall = (climate.monthlyRain[mIdx] ?? 0) * 3.2;
    }
    if (climate.monthlyTmean && climate.monthlyTmean[mIdx] != null) {
      periodTempMean = climate.monthlyTmean[mIdx] ?? climate.meanTempC;
    }
  }

  // 2. Compute Temperature Score
  const tempScore = calculateTrapezoidScore(
    periodTempMean,
    crop.tOptMin,
    crop.tOptMax,
    crop.tAbsMin,
    crop.tAbsMax
  );

  let tempStatus: 'Optimal' | 'Tolerable' | 'Heat Stress' | 'Cold Stress' = 'Optimal';
  let tempExplanation = '';
  if (periodTempMean >= crop.tOptMin && periodTempMean <= crop.tOptMax) {
    tempStatus = 'Optimal';
    tempExplanation = `Mean temperature of ${periodTempMean.toFixed(1)} °C aligns with the optimal thermal requirement (${crop.tOptMin}–${crop.tOptMax} °C).`;
  } else if (periodTempMean > crop.tOptMax) {
    tempStatus = periodTempMean > crop.tAbsMax ? 'Heat Stress' : 'Tolerable';
    tempExplanation = `Mean temperature of ${periodTempMean.toFixed(1)} °C is above optimal (${crop.tOptMax} °C); requires heat-tolerant cultivars or shade protection.`;
  } else {
    tempStatus = periodTempMean < crop.tAbsMin ? 'Cold Stress' : 'Tolerable';
    tempExplanation = `Mean temperature of ${periodTempMean.toFixed(1)} °C is cooler than optimal (${crop.tOptMin} °C); protect young seedlings from cold dips.`;
  }

  // 3. Compute Rainfall / Moisture Score
  // Note: For irrigated crops (like wheat, potato, mustard, sugarcane), deficit rain is mitigated with irrigation guidance
  let rainScore = calculateTrapezoidScore(
    periodRainfall,
    crop.rOptMin,
    crop.rOptMax,
    crop.rAbsMin,
    crop.rAbsMax
  );

  let rainStatus: 'Optimal' | 'Adequate (Supplemental Irrigation)' | 'Deficit' | 'Excessive' = 'Optimal';
  let rainExplanation = '';

  if (periodRainfall >= crop.rOptMin && periodRainfall <= crop.rOptMax) {
    rainStatus = 'Optimal';
    rainExplanation = `Expected seasonal rainfall (${periodRainfall.toFixed(0)} mm) satisfies crop water requirements (${crop.rOptMin}–${crop.rOptMax} mm).`;
  } else if (periodRainfall < crop.rOptMin) {
    if (crop.waterNeed === 'Low' || crop.category === 'Cereals & Millets' || crop.category === 'Oilseeds') {
      // Highly manageable with minimal supplemental irrigation
      rainStatus = 'Adequate (Supplemental Irrigation)';
      rainScore = Math.max(rainScore, 65);
      rainExplanation = `Rainfall (${periodRainfall.toFixed(0)} mm) is below optimal (${crop.rOptMin} mm), but feasible with 2–3 supplemental irrigations.`;
    } else {
      rainStatus = 'Deficit';
      rainExplanation = `Moisture deficit: rainfall (${periodRainfall.toFixed(0)} mm) is below the crop's normal threshold (${crop.rOptMin} mm); requires assured tube well or canal irrigation.`;
    }
  } else {
    rainStatus = 'Excessive';
    rainExplanation = `Seasonal rainfall (${periodRainfall.toFixed(0)} mm) is high. Ensure ridge planting, raised beds, or field drainage to prevent waterlogging.`;
    if (crop.waterNeed === 'High') {
      rainScore = Math.max(rainScore, 80); // Rice, Sugarcane, Spices love high rain
    }
  }

  // 4. Season Compatibility Bonus/Penalty
  let seasonFitScore = 90;
  if (selectedPeriod.type === 'season') {
    const s = selectedPeriod.value as AgriculturalSeason;
    if (crop.seasons.includes(s) || crop.seasons.includes('annual')) {
      seasonFitScore = 100;
    } else {
      seasonFitScore = 40; // Mismatched agricultural calendar season
    }
  } else {
    const m = selectedPeriod.value as number;
    if (crop.sowingMonths.includes(m)) {
      seasonFitScore = 100;
    } else {
      seasonFitScore = 60;
    }
  }

  // 5. Overall Weighted Suitability Score
  const isProjection = climate.dataMode === 'projection';
  const scenario = climate.scenario || 'ssp245';
  const projectedYear = climate.projectedYear || 2027;

  // Under SSP5-8.5 (high emissions), elevate thermal stress penalty slightly for crops with low heat tolerance
  let thermalStressDeduction = 0;
  const effectiveMaxTemp = climate.maxTempC + (scenario === 'ssp585' ? 0.6 : 0.0);
  if (isProjection && effectiveMaxTemp > crop.tOptMax) {
    thermalStressDeduction = Math.min(18, Math.round((effectiveMaxTemp - crop.tOptMax) * 3.5));
  }

  const overallScore = Math.max(
    25,
    Math.min(
      98,
      Math.round(tempScore * 0.40 + rainScore * 0.40 + seasonFitScore * 0.20 - thermalStressDeduction)
    )
  );

  let tier: SuitabilityTier = 'Highly Suitable';
  if (overallScore >= 75) {
    tier = 'Highly Suitable';
  } else if (overallScore >= 55) {
    tier = 'Suitable';
  } else {
    tier = 'Less Suitable';
  }

  // 6. Generate Explainable Bullet Points
  const reasons: string[] = [];
  if (isProjection) {
    reasons.push(
      `Projected Rainfall: ${periodRainfall.toFixed(0)} mm expected in ${projectedYear} under CMIP6 ${scenario.toUpperCase()} vs ${crop.rOptMin}–${crop.rOptMax} mm crop requirement (${rainStatus}).`
    );
    reasons.push(
      `Projected Thermal Window: ${periodTempMean.toFixed(1)} °C mean / ${effectiveMaxTemp.toFixed(1)} °C peak temp projected in ${projectedYear} vs ${crop.tOptMin}–${crop.tOptMax} °C optimal range (${tempStatus}).`
    );
    reasons.push(
      `Future Evapotranspiration: ${crop.waterNeed} water demand under ${scenario === 'ssp585' ? 'elevated emissions' : 'moderate mitigation'}. ${crop.irrigationGuidance}`
    );
  } else {
    reasons.push(
      `Rainfall Fit: ${periodRainfall.toFixed(0)} mm expected vs ${crop.rOptMin}–${crop.rOptMax} mm ideal requirement (${rainStatus}).`
    );
    reasons.push(
      `Temperature Fit: ${periodTempMean.toFixed(1)} °C mean temperature aligns with ${crop.tOptMin}–${crop.tOptMax} °C thermal window (${tempStatus}).`
    );
    reasons.push(
      `Water Requirement: Classified as ${crop.waterNeed} water demand. ${crop.irrigationGuidance}`
    );
  }

  // Future Climate Risk assessment
  let climateRisks = crop.weatherRisks;
  if (isProjection) {
    if (effectiveMaxTemp > crop.tOptMax) {
      climateRisks = `⚠️ Elevated heat-stress risk under ${projectedYear} warming: peak temperatures projected around ${effectiveMaxTemp.toFixed(1)} °C exceed crop optimal upper limit (${crop.tOptMax} °C). Risk of flower drop and shortened grain-filling window.`;
    } else if (periodRainfall < crop.rOptMin * 0.8) {
      climateRisks = `⚠️ Projected moisture deficit: higher evaporative demand in ${projectedYear} will require 15–20% higher supplemental irrigation to avoid yield dip.`;
    } else if (periodRainfall > crop.rOptMax * 1.15) {
      climateRisks = `⚠️ Monsoonal pulse intensification: projected rainfall (${Math.round(periodRainfall)} mm) increases localized root waterlogging risk during peak bursts.`;
    } else {
      climateRisks = `Favorable projected climate envelope: thermal and precipitation trajectories in ${projectedYear} align with crop physiological tolerance.`;
    }
  }

  const scenarioExplanation = isProjection
    ? `Evaluated using CMIP6 High-Res Ensemble (CMCC_CM2_VHR4, EC_Earth3P_HR, MRI_AGCM3_2_S) under IPCC AR6 ${scenario.toUpperCase()} (${scenario === 'ssp245' ? 'Middle of the Road · Moderate Mitigation' : 'High Emissions · Accelerated Warming'}) for ${projectedYear}.`
    : undefined;

  return {
    crop,
    score: overallScore,
    tier,
    reasons,
    rainfallFit: {
      expectedMm: Math.round(periodRainfall),
      requiredRange: [crop.rOptMin, crop.rOptMax],
      status: rainStatus,
      explanation: rainExplanation,
    },
    temperatureFit: {
      observedC: Math.round(periodTempMean * 10) / 10,
      optimalRange: [crop.tOptMin, crop.tOptMax],
      status: tempStatus,
      explanation: tempExplanation,
    },
    waterFit: {
      category: crop.waterNeed,
      explanation: crop.irrigationGuidance,
    },
    sowingWindow: crop.sowingWindow,
    weatherRisks: climateRisks,
    practicalAdvice: isProjection
      ? `${crop.practicalAdvice} Recommended adaptation: prioritize climate-resilient certified varieties to mitigate ${projectedYear} thermal/precipitation variability.`
      : crop.practicalAdvice,
    isProjection,
    projectedYear: isProjection ? projectedYear : undefined,
    scenario: isProjection ? scenario : undefined,
    projectedRainfallMm: isProjection ? Math.round(periodRainfall) : undefined,
    projectedMeanTempC: isProjection ? Math.round(periodTempMean * 10) / 10 : undefined,
    projectedMaxTempC: isProjection ? Math.round(effectiveMaxTemp * 10) / 10 : undefined,
    projectedRainUncertaintyRangeMm: climate.rainUncertaintyRangeMm,
    projectedTempUncertaintyRangeC: climate.tempUncertaintyRangeC,
    modelsUsed: climate.modelsUsed,
    climateRisks,
    scenarioExplanation,
  };
}

/**
 * Filter and Rank Crop Recommendations
 */
export function getRankedCropRecommendations(
  climate: ClimateContextForAdvisory,
  period: {
    type: 'season' | 'month';
    value: AgriculturalSeason | number;
  },
  categoryFilter: CropCategory | 'All' = 'All'
): CropRecommendationResult[] {
  const evaluated = INDIAN_CROPS_DATABASE.map((c) =>
    evaluateCropSuitability(c, climate, period)
  );

  const filtered =
    categoryFilter === 'All'
      ? evaluated
      : evaluated.filter((r) => r.crop.category === categoryFilter);

  // Sort descending by score
  return filtered.sort((a, b) => b.score - a.score);
}
