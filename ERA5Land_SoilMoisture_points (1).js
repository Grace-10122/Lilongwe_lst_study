/**************************************************************************************
 * ERA5-Land soil moisture at sampling points — Lilongwe, hot-dry season 2013–2025
 *
 * What it does
 *   For each year, averages ERA5-Land monthly soil moisture for September–October
 *   (the same window as the Landsat composites) and samples it at every point.
 *   Exports one CSV row per point per year, with the ERA5-Land grid-cell centre so
 *   standard errors can later be clustered by grid cell.
 *
 * Dataset: ECMWF/ERA5_LAND/MONTHLY_AGGR (~0.1°, about 11 km)
 *   volumetric_soil_water_layer_1 = 0–7 cm   (m³/m³)  -> main variable
 *   volumetric_soil_water_layer_2 = 7–28 cm  (m³/m³)  -> root zone, for a sensitivity check
 *
 * Before running
 *   1. In ArcGIS Pro, open your 1,000 random points, add a field "PointID" (Long) and
 *      calculate it as !OBJECTID! (or the ID your Points.csv uses).
 *   2. Export the points as a shapefile and upload it in the Code Editor:
 *      Assets → NEW → Shape files (.shp, .shx, .dbf, .prj together).
 *   3. Paste the asset path below and click Run, then go to the Tasks tab and click RUN.
 **************************************************************************************/

// ------------------------------- SETTINGS -------------------------------------------
var points     = ee.FeatureCollection('projects/YOUR-PROJECT/assets/Lilongwe_points'); // <-- edit
var ID_FIELD   = 'PointID';      // point ID field in the uploaded shapefile
var START_YEAR = 2013;
var END_YEAR   = 2025;
var START_MONTH = 9;             // September
var END_MONTH   = 10;            // October
var EXPORT_FOLDER = 'GEE_exports';
// --------------------------------------------------------------------------------------

print('Number of points:', points.size());
Map.centerObject(points, 9);
Map.addLayer(points, {color: 'red'}, 'Sampling points');

var era = ee.ImageCollection('ECMWF/ERA5_LAND/MONTHLY_AGGR')
  .select(['volumetric_soil_water_layer_1', 'volumetric_soil_water_layer_2'],
          ['SM_ERA5_L1', 'SM_ERA5_L2']);

// Native ERA5-Land grid, so every value is taken from the cell that contains the point
var projInfo = era.first().projection().getInfo();

// Cell-centre longitude/latitude: identical for all points in the same ERA5-Land cell
var cellCoords = ee.Image.pixelLonLat().rename(['cell_lon', 'cell_lat']);

var years = ee.List.sequence(START_YEAR, END_YEAR);

var sampledByYear = years.map(function (y) {
  y = ee.Number(y);
  var seasonal = era
    .filter(ee.Filter.calendarRange(y, y, 'year'))
    .filter(ee.Filter.calendarRange(START_MONTH, END_MONTH, 'month'));

  var img = seasonal.mean().addBands(cellCoords);

  var sampled = img.reduceRegions({
    collection: points.select([ID_FIELD]),
    reducer: ee.Reducer.first(),
    crs: projInfo.crs,
    crsTransform: projInfo.transform
  });

  return sampled.map(function (f) {
    return f.set({'Year': y.int(), 'n_months': seasonal.size()});
  });
});

var allSamples = ee.FeatureCollection(sampledByYear).flatten();

// ---------------- Quick checks (Console) ----------------
print('Rows (should be points × years):', allSamples.size());
print('First rows:', allSamples.limit(5));
print('Rows with missing SM (should be 0):',
      allSamples.filter(ee.Filter.notNull(['SM_ERA5_L1']).not()).size());
print('Distinct ERA5-Land cells covering the points:',
      allSamples.filter(ee.Filter.eq('Year', START_YEAR))
                .aggregate_array('cell_lon')
                .zip(allSamples.filter(ee.Filter.eq('Year', START_YEAR)).aggregate_array('cell_lat'))
                .distinct().size());

// Yearly mean soil moisture over the points (should vary between years)
var yearly = ee.FeatureCollection(years.map(function (y) {
  var fc = allSamples.filter(ee.Filter.eq('Year', ee.Number(y).int()));
  return ee.Feature(null, {
    'Year': y,
    'SM_0_7cm': fc.aggregate_mean('SM_ERA5_L1'),
    'SM_7_28cm': fc.aggregate_mean('SM_ERA5_L2')
  });
}));
print(ui.Chart.feature.byFeature(yearly, 'Year', ['SM_0_7cm', 'SM_7_28cm'])
  .setOptions({title: 'Mean Sep–Oct ERA5-Land soil moisture at sampling points',
               hAxis: {title: 'Year', format: '####'},
               vAxis: {title: 'Volumetric soil water (m³/m³)'}}));

// Map preview of one year
var preview = era.filter(ee.Filter.calendarRange(END_YEAR, END_YEAR, 'year'))
                 .filter(ee.Filter.calendarRange(START_MONTH, END_MONTH, 'month'))
                 .mean().select('SM_ERA5_L1');
Map.addLayer(preview.clip(points.geometry().bounds().buffer(20000)),
             {min: 0.05, max: 0.35, palette: ['#8c510a', '#f6e8c3', '#5ab4ac', '#01665e']},
             'ERA5-Land SM 0–7 cm, Sep–Oct ' + END_YEAR);

// ---------------- Export ----------------
Export.table.toDrive({
  collection: allSamples,
  description: 'ERA5Land_SM_points_' + START_YEAR + '_' + END_YEAR,
  folder: EXPORT_FOLDER,
  fileFormat: 'CSV',
  selectors: [ID_FIELD, 'Year', 'SM_ERA5_L1', 'SM_ERA5_L2', 'cell_lon', 'cell_lat', 'n_months']
});
