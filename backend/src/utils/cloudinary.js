const { randomUUID } = require('crypto');
const { v2: cloudinary } = require('cloudinary');

const configureCloudinary = () => {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error('Cloudinary upload is not configured');
  }

  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET
  });
};

const uploadBuffer = (file, folder, resourceType) => new Promise((resolve, reject) => {
  try {
    configureCloudinary();
  } catch (error) {
    reject(error);
    return;
  }

  cloudinary.uploader.upload_stream({
    folder,
    resource_type: resourceType,
    ...(resourceType === 'raw' ? { public_id: `${randomUUID()}.pdf` } : {})
  }, (error, result) => {
    if (error) {
      reject(error);
      return;
    }
    if (!result || !result.secure_url || !result.public_id) {
      reject(new Error('Cloudinary returned an incomplete upload result'));
      return;
    }
    resolve(result);
  }).end(file.buffer);
});

const deleteAsset = (asset, resourceType) => new Promise((resolve, reject) => {
  try {
    configureCloudinary();
  } catch (error) {
    reject(error);
    return;
  }

  cloudinary.uploader.destroy(asset.public_id, { resource_type: resourceType }, (error, result) => {
    if (error) {
      reject(error);
      return;
    }
    resolve(result);
  });
});

const deleteAssetByUrl = (secureUrl, resourceType) => {
  let url;
  try {
    url = new URL(secureUrl);
  } catch {
    return Promise.reject(new Error('Invalid Cloudinary asset URL'));
  }
  if (url.hostname !== 'res.cloudinary.com') {
    return Promise.reject(new Error('Asset URL is not hosted by Cloudinary'));
  }

  const segments = url.pathname.split('/').filter(Boolean);
  const uploadIndex = segments.findIndex((segment, index) =>
    segment === resourceType && segments[index + 1] === 'upload'
  );
  if (uploadIndex < 0) {
    return Promise.reject(new Error('Cloudinary asset URL has an unexpected resource type'));
  }

  const publicIdSegments = segments.slice(uploadIndex + 2);
  if (/^v\d+$/.test(publicIdSegments[0] || '')) publicIdSegments.shift();
  if (publicIdSegments.length === 0) {
    return Promise.reject(new Error('Cloudinary asset URL is missing its public ID'));
  }

  let publicId = publicIdSegments.join('/');
  if (resourceType === 'image') publicId = publicId.replace(/\.[^/.]+$/, '');
  return deleteAsset({ public_id: publicId }, resourceType);
};

module.exports = { uploadBuffer, deleteAsset, deleteAssetByUrl };
