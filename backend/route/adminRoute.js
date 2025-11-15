const express = require('express');
const router = express.Router();
const multer = require('multer');
const upload = multer({ dest: 'uploads/' });
const { loginAdmin, addDoctor,getAllDoctor ,
     changeAvailability,allAppointmentsAdmin ,
     adminDashboard,appointmentCancelByAdmin,approveDoctor} = require('../controller/adminController');
const { authAdmin } = require('../middleware/authAdmin');


router.post('/login', loginAdmin);
router.post('/add-doctor',authAdmin,upload.single('image'),addDoctor);
router.get('/get-allDoctor',authAdmin,getAllDoctor);
router.patch('/doctors/change-availability', authAdmin, changeAvailability);
router.get("/appointments-admin" , authAdmin,allAppointmentsAdmin);
router.get("/dashboard-admin" , authAdmin,adminDashboard);
router.post("/appointmentCancel-admin" , authAdmin,appointmentCancelByAdmin);

//router.patch('/doctors-approve/:doctorId', authAdmin, approveDoctor); // when use - const {doctorId}=req.params;
router.patch("/doctors-approve",authAdmin,approveDoctor) // when use -const {doctorId} = req.body ;



module.exports = router;
