Pod::Spec.new do |s|
  s.name           = 'AgeSignal'
  s.version        = '1.0.0'
  s.summary        = 'Asks the phone for the age group, only where a law requires it.'
  s.description    = s.summary
  s.license        = 'UNLICENSED'
  s.author         = 'Tavvy'
  s.homepage       = 'https://tavvy.com'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  # Apple added it in iOS 26; older phones must still open the app.
  s.weak_frameworks = 'DeclaredAgeRange'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '*.swift'
end
