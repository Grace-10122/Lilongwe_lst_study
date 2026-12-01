// -----------------------------
// 1. Define Lilongwe bounding box
// -----------------------------
var lilongwe_bbox = 
    /* color: #d63000 */
    /* displayProperties: [
      {
        "type": "rectangle"
      }
    ] */
    ee.Geometry.Polygon(
        [[[33.01939163356986, -13.186692449318135],
          [33.01939163356986, -14.636961788223024],
          [34.44761428981986, -14.636961788223024],
          [34.44761428981986, -13.186692449318135]]], null, false);

Map.addLayer(lilongwe_bbox, {color: 'red'}, 'Lilongwe bbox');
Map.centerObject(lilongwe_bbox);

Map.centerObject(lilongwe_bbox, 10);

// -----------------------------
// 2. Set the year and band you want
// -----------------------------
var year = 2025;      // change this to any year
var bandName = 'B10';  // choose ONE band:Thermal is ST_B10, Red is SR_B4, NIR is SR_B5

// -----------------------------
// 3. Filter Landsat for that year
// -----------------------------
var start = ee.Date.fromYMD(year, 9, 1);
var end   = ee.Date.fromYMD(year, 10, 31);

//--------------------------------------
// 3. Cloud masking function (very important)
//----------------------------------------
function maskClouds(image) {
  var qa = image.select('QA_PIXEL');
  
  //Bits 3 = cloud, 4 = cloud shadow
  var mask = qa.bitwiseAnd(1 << 3).eq(0)
              .and(qa.bitwiseAnd(1 << 4).eq(0));
              
  return image.updateMask(mask);
}

//---------------------------------------
//4. Load Landsat 8 SR ("LANDSAT/LC08/C02/T1_L2") or ("LANDSAT/LC08/C02/T1_TOA"), filter, mask
//----------------------------------------
var collection = ee.ImageCollection("LANDSAT/LC08/C02/T1_TOA")
                    .filterDate(start, end)
                    .filterBounds(lilongwe_bbox)
                    .map(maskClouds);

//--------------------------------------------
// 5. Reduce summer images for typical summer conditions
//---------------------------------------------
// Get the median image and select ONE band
var image = collection.median().select(bandName);

// 6. Clip to lilongwe
var clipped = image.clip(lilongwe_bbox);

// -----------------------------
// 7. Export the SINGLE band
// -----------------------------
Export.image.toDrive({
  image: clipped,
  description: 'lilongwe_' + year + '_' + bandName,
  fileNamePrefix: 'lilongwe_' + year + '_' + bandName,
  folder: 'LilongweData',
  region: lilongwe_bbox,
  scale: 30,
  crs: 'EPSG:4326',
  maxPixels: 1e13
});
