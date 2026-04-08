import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { v4 as uuid } from 'uuid';
import { extname } from 'path';

export const ChauffeurDocsInterceptor = FileFieldsInterceptor(
  [
    { name: 'vehicleImage', maxCount: 1 },
    { name: 'insuranceCert', maxCount: 1 },
    { name: 'portPermit', maxCount: 1 },
    { name: 'forHirePermit', maxCount: 1 },
    { name: 'limoCredentials', maxCount: 1 },
  ],
  {
    storage: diskStorage({
      destination: (req, file, cb) => {
        // Vehicle images go to uploads/vehicles, docs go to uploads/chauffeur-docs
        const dest =
          file.fieldname === 'vehicleImage'
            ? './uploads/vehicles'
            : './uploads/chauffeur-docs';
        cb(null, dest);
      },
      filename: (req, file, cb) => {
        const ext = extname(file.originalname);
        cb(null, `${uuid()}${ext}`);
      },
    }),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB per file
    fileFilter: (req, file, cb) => {
      if (file.fieldname === 'vehicleImage') {
        const allowed = /\.(jpg|jpeg|png|gif|webp)$/i;
        if (allowed.test(extname(file.originalname))) {
          cb(null, true);
        } else {
          cb(
            new Error('Only image files are allowed for vehicle photo'),
            false,
          );
        }
      } else {
        const allowed = /\.(pdf|jpg|jpeg|png|gif|webp)$/i;
        if (allowed.test(extname(file.originalname))) {
          cb(null, true);
        } else {
          cb(new Error('Only PDF and image files are allowed'), false);
        }
      }
    },
  },
);
