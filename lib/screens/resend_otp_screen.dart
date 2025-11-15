import 'package:doctor_appointment/screens/home_screen.dart';
import 'package:doctor_appointment/services/auth_service.dart';
import 'package:flutter/material.dart';
import 'package:pinput/pinput.dart'; // Or you can use pin_code_fields

class OtpResendScreen extends StatefulWidget {
  final String email;

  const OtpResendScreen({super.key, required this.email});

  @override
  State<OtpResendScreen> createState() => _OtpResendScreenState();
}

class _OtpResendScreenState extends State<OtpResendScreen> {
  bool _isLoading = false;
  bool _isSent = false;
  bool _isVerifying = false;
  //String _otp = '';
  final TextEditingController _otpController = TextEditingController();
    final FocusNode _otpFocusNode = FocusNode();



  Future<void> _resendOtp() async {
    setState(() => _isLoading = true);

    try {
      final response = await AuthService.resendOtp(email: widget.email);

      if (response['success'] == true) {
        setState(() => _isSent = true);
        ScaffoldMessenger.of(context)
            .showSnackBar(const SnackBar(content: Text('OTP resent successfully')));
      } else {
        throw Exception(response['message'] ?? 'Failed to resend OTP');
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _verifyOtp(String otp) async {
    if (otp.length != 6) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter a valid 6-digit OTP')),
      );
      return;
    }

    setState(() => _isVerifying = true);

    try {
      final response =
          await AuthService.verifyOtp(email: widget.email, otp: otp);

      if (response['success'] == true) {
        ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('OTP verified successfully')));
        
        // Navigate to HomeScreen
        if (mounted) {
          Navigator.push(context, MaterialPageRoute(builder: (context)=>HomeScreen()));
        }
      } else {
        _otpController.clear(); // clear the OTP input
        _otpFocusNode.requestFocus(); // focus back on input
        throw Exception(response['message'] ?? 'Invalid OTP');
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _isVerifying = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Resend OTP')),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('We will send a new OTP to ${widget.email}',
                style: const TextStyle(fontSize: 16)),
            const SizedBox(height: 30),

            ElevatedButton(
              onPressed: _isLoading ? null : _resendOtp,
              style: ElevatedButton.styleFrom(
                  minimumSize: const Size(double.infinity, 50)),
              child: _isLoading
                  ? const CircularProgressIndicator(color: Colors.white)
                  : const Text('Resend OTP'),
            ),

            if (_isSent) ...[
              const SizedBox(height: 20),
              const Text(
                'Enter the OTP sent to your email:',
                style: TextStyle(color: Colors.green),
              ),
              const SizedBox(height: 15),

              // PIN Code input
              Pinput(
                controller: _otpController,
                focusNode: _otpFocusNode,
                length: 6,
                keyboardType: TextInputType.number,
                onCompleted: _verifyOtp,
              ),

              const SizedBox(height: 20),
              ElevatedButton(
  onPressed: _isVerifying ? null : () => _verifyOtp(_otpController.text.trim()),
  style: ElevatedButton.styleFrom(
      minimumSize: const Size(double.infinity, 50)),
  child: _isVerifying
      ? const CircularProgressIndicator(color: Colors.white)
      : const Text('Verify OTP'),
),

            ],
          ],
        ),
      ),
    );
  }
}
