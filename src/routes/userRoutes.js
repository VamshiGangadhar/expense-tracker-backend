const express = require('express');
const userController = require('../controllers/userController');
const auth = require('../middleware/auth');
const router = express.Router();

router.post('/register', userController.register);
router.post('/login', userController.login);
router.get('/settings', auth, userController.getSettings);
router.put('/settings', auth, userController.updateSettings);

module.exports = router;