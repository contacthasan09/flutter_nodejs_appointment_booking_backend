import 'dart:convert';
import 'package:http/http.dart' as http;

class AuthService {
 static const baseUrl = "http://localhost:5000/api/users";

  static Future<Map<String, dynamic>> registerUser({
  required String name,
  required String email,
  required String password,
  String? profileImagePath, // make it nullable
}) async {
  var uri = Uri.parse('$baseUrl/register');

  var request = http.MultipartRequest('POST', uri);
  request.fields['name'] = name;
  request.fields['email'] = email;
  request.fields['password'] = password;

  if (profileImagePath != null && profileImagePath.isNotEmpty) {
    request.files.add(await http.MultipartFile.fromPath('profileImage', profileImagePath));
  }

  var streamedResponse = await request.send();
  var response = await http.Response.fromStream(streamedResponse);

  return jsonDecode(response.body);
}


  static Future<Map<String, dynamic>> loginUser({
    required String email,
    required String password,
  }) async {
    var response = await http.post(
      Uri.parse('$baseUrl/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email, 'password': password}),
    );
    return jsonDecode(response.body);
  }

  static Future<Map<String, dynamic>> verifyOtp({
    required String email,
    required String otp,
  }) async {
    var response = await http.post(
      Uri.parse('$baseUrl/verify-otp'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email, 'otp': otp}),
    );
    return jsonDecode(response.body);
  }

  static Future<Map<String, dynamic>> resendOtp({
    required String email,
  }) async {
    var response = await http.post(
      Uri.parse('$baseUrl/resend-otp'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email}),
    );
    return jsonDecode(response.body);
  }

  static Future<Map<String, dynamic>> logoutUser({required String token}) async {
    var response = await http.post(
      Uri.parse('$baseUrl/logout'),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $token',
      },
    );
    return jsonDecode(response.body);
  }


  // 🔹 Forgot Password
  static Future<Map<String, dynamic>> forgotPassword({
    required String email,
  }) async {
    var response = await http.post(
      Uri.parse('$baseUrl/forgot-password'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email}),
    );
    return jsonDecode(response.body);
  }

  // 🔹 Reset Password
  static Future<Map<String, dynamic>> resetPassword({
    required String email,
    required String otp,
    required String newPassword,
  }) async {
    var response = await http.post(
      Uri.parse('$baseUrl/reset-password'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'email': email,
        'otp': otp,
        'newPassword': newPassword,
      }),
    );
    return jsonDecode(response.body);
  }



}




