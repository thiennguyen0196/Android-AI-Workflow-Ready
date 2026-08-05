package fixture.compose

import androidx.compose.runtime.Composable

@Composable fun MainNav() {
    NavHost(navController = rememberNavController(), startDestination = "home") {
        composable("home") { HomeScreen() }
        composable("details/{id}") { DetailScreen() }
    }
}
