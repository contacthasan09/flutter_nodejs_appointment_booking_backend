import 'package:doctor_appointment/screens/login_screen.dart';
import 'package:doctor_appointment/services/auth_service.dart';
import 'package:doctor_appointment/services/secure_storage.dart';
import 'package:flutter/material.dart';


class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  bool _isLoggingOut = false;

  Future<void> _logout() async {
  setState(() => _isLoggingOut = true);

  try {
    final token = await SecureStorage.getToken();

    if (token != null) {
      final response = await AuthService.logoutUser(token: token);
      if (response['success'] != true) {
        throw Exception(response['message'] ?? 'Logout failed');
      }
    }

    // Delete token locally regardless of API success (stateless JWT)
    await SecureStorage.deleteToken();

    if (mounted) {
      Navigator.of(context, rootNavigator: true).pushAndRemoveUntil(
        MaterialPageRoute(builder: (context) => const LoginScreen()),
        (route) => false,
      );
    }
  } catch (e) {
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Logout failed: $e')),
      );
    }
  } finally {
    if (mounted) setState(() => _isLoggingOut = false);
  }
}


  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Doctor Appointment Home'),
        actions: [
          _isLoggingOut
              ? const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 16),
                  child: Center(
                    child: SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2),
                    ),
                  ),
                )
              : IconButton(
                  icon: const Icon(Icons.logout),
                  tooltip: 'Logout',
                  onPressed: _logout,
                ),
        ],
      ),
      body: const Center(
        child: Text(
          'Welcome to the Doctor Appointment App!',
          style: TextStyle(fontSize: 18),
        ),
      ),
    );
  }
}
