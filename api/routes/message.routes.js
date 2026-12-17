import express from 'express';
import {
  editMessage,
  deleteMessage,
  getChatMessages,
  reactToMessage,
  markAsRead,
  sendOneToOneMessage,
  uploadFile,
  deleteUploadedFile,
  getChatMedia,
  proxyDownload
} from '../Controllers/message.controller.js';
import { authMiddleware } from '../Middlewares/auth.middleware.js';
import { uploadSingleFile, uploadMultipleFiles } from '../Middlewares/upload.middleware.js';

const router = express.Router();

router.post('/upload', 
  authMiddleware,
  uploadSingleFile,  
  uploadFile
);

router.post('/upload-multiple',
  authMiddleware,
  uploadMultipleFiles,   
  uploadFile
);

router.delete('/file',
  authMiddleware,
  deleteUploadedFile
);

router.post('/send',
  authMiddleware,
  sendOneToOneMessage   
);

router.get('/chats/:chatId/messages', authMiddleware, getChatMessages);

router.get('/media/:chatId', authMiddleware, getChatMedia);

router.put('/:messageId', authMiddleware, editMessage);

router.delete('/:messageId', authMiddleware, deleteMessage);

router.post('/:messageId/reaction', authMiddleware, reactToMessage);

router.post('/:messageId/read', authMiddleware, markAsRead);
router.get('/proxy-download', authMiddleware, proxyDownload);

router.put('/test/:id', authMiddleware, (req, res) => {
  res.json({ 
    success: true, 
    message: 'PUT route works', 
    id: req.params.id,
    body: req.body 
  });
});

export default router;