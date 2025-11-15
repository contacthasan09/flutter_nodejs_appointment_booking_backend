import 'package:doctor_appointment/screens/home_screen.dart';
import 'package:doctor_appointment/screens/resend_otp_screen.dart';
import 'package:doctor_appointment/services/auth_service.dart';
import 'package:flutter/material.dart';
import 'package:pin_code_fields/pin_code_fields.dart';

class OtpVerificationScreen extends StatefulWidget {
  final String email;

  const OtpVerificationScreen({super.key, required this.email});

  @override
  State<OtpVerificationScreen> createState() => _OtpVerificationScreenState();
}

class _OtpVerificationScreenState extends State<OtpVerificationScreen> {
  final _otpController = TextEditingController();
  bool _isLoading = false;

  Future<void> _verifyOtp() async {
  final otp = _otpController.text.trim();
  print('Verifying OTP: $otp for email: ${widget.email}');

  if (otp.length != 6) {
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Enter valid 6-digit OTP')));
    return;
  }

  setState(() => _isLoading = true);

  try {
    final response = await AuthService.verifyOtp(email: widget.email, otp: otp);
    print('OTP verification response: $response');

    if (response['success'] == true) {
      if (mounted) {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(builder: (context) => const HomeScreen()),
        );
      }
    } else {
      throw Exception(response['message'] ?? 'OTP verification failed');
    }
  } catch (e) {
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  } finally {
    if (mounted) setState(() => _isLoading = false);
  }
}


  @override
  void dispose() {
    _otpController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Verify OTP')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          children: [
            const Text('Enter the 6-digit OTP sent to your email', style: TextStyle(fontSize: 16)),
            const SizedBox(height: 30),
            PinCodeTextField(
  appContext: context,
  length: 6,
  controller: _otpController,
  keyboardType: TextInputType.number,
  onChanged: (value) {
    // Remove _otpController.text = value; line here
    if (value.length < 6) {
      debugPrint("Waiting for complete OTP...");
    }
  },
  onCompleted: (value) => _verifyOtp(),
),

            const SizedBox(height: 30),
            ElevatedButton(
              onPressed: _verifyOtp,
              style: ElevatedButton.styleFrom(minimumSize: const Size(double.infinity, 50)),
              child: _isLoading
                  ? const CircularProgressIndicator(color: Colors.white)
                  : const Text('Verify'),
            ),
            const SizedBox(height: 20),
            TextButton(
              onPressed: () {
                // Clear OTP input
                 _otpController.clear();
                Navigator.push(context, MaterialPageRoute(
                  builder: (context)=>OtpResendScreen(email: widget.email)));
              },
              child: const Text('Didn\'t receive OTP? Resend'),
            ),
          ],
        ),
      ),
    );
  }
}
